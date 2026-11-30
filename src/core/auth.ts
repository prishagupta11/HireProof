/**
 * @file src/core/auth.ts
 * Pure functional authentication engine for HireProof.
 * Implements PBKDF2-SHA-256 password derivation (150,000 iterations), constant-time verification,
 * corporate email domain binding for HR accounts, rate limiting, and session lifecycle management.
 */

import type { UserAccount, AccountType, AuthSession } from '../types';
import { FREE_EMAIL_DOMAINS, getEmailDomain } from './domainRules';

export const PBKDF2_ITERATIONS = 150000;
export const SALT_BYTES = 16;
export const HASH_BITS = 256;
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 60 * 1000; // 60 seconds
export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const SESSION_WARNING_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes before expiry

export interface LoginAttemptRecord {
  count: number;
  lockedUntil: number | null;
}

export interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
  accountType: AccountType;
}

export interface PasswordStrength {
  score: number; // 0 to 4
  label: 'Very weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  meetsMinimum: boolean;
  feedback: string[];
}

/**
 * Converts a byte array to a hex string.
 */
export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Converts a hex string to a byte array.
 */
export function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.trim();
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Generates a cryptographically random salt (16 bytes).
 */
export function generateSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < SALT_BYTES; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

/**
 * Derives a PBKDF2-SHA-256 key from a plaintext password and salt.
 * Uses 150,000 iterations and outputs a 256-bit hexadecimal string.
 */
export async function derivePasswordHash(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const passwordKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    passwordKey,
    HASH_BITS
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

/**
 * Constant-time comparison between two hex strings to prevent timing attacks.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Evaluates password strength with actionable guidance.
 */
export function evaluatePasswordStrength(password: string): PasswordStrength {
  const feedback: string[] = [];
  let score = 0;

  if (password.length >= MIN_PASSWORD_LENGTH) {
    score += 1;
  } else {
    feedback.push(`Use at least ${MIN_PASSWORD_LENGTH} characters`);
  }

  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score += 1;
  } else {
    feedback.push('Include both uppercase and lowercase letters');
  }

  if (/\d/.test(password)) {
    score += 1;
  } else {
    feedback.push('Add at least one number');
  }

  if (/[^a-zA-Z0-9]/.test(password)) {
    score += 1;
  } else {
    feedback.push('Add at least one symbol or special character');
  }

  if (password.length >= 16) {
    score = Math.min(4, score + 1);
  }

  const labels: PasswordStrength['label'][] = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const label = labels[Math.min(score, 4)];

  return {
    score,
    label,
    meetsMinimum: password.length >= MIN_PASSWORD_LENGTH,
    feedback,
  };
}

/**
 * Matches an email domain against the official enterprise registry for HR accounts.
 */
export function matchOfficialCompany(
  email: string,
  officialDomains: Record<string, string[]>
): { company: string | null; error?: string } {
  const domain = getEmailDomain(email);
  if (!domain) {
    return { company: null, error: 'Please enter a valid work email address.' };
  }

  if (FREE_EMAIL_DOMAINS.has(domain)) {
    return {
      company: null,
      error: `HR accounts cannot use free webmail (@${domain}). Please enter your official corporate email address.`,
    };
  }

  for (const [company, domains] of Object.entries(officialDomains)) {
    for (const d of domains) {
      const cleanOfficial = d.toLowerCase();
      if (domain === cleanOfficial || domain.endsWith('.' + cleanOfficial)) {
        return { company };
      }
    }
  }

  return {
    company: null,
    error: `The domain "@${domain}" is not in our verified company registry. HR verifiers must represent a registered enterprise.`,
  };
}

/**
 * Registers a new user account with PBKDF2 password derivation.
 */
export async function registerUser(
  existingUsers: UserAccount[],
  input: SignUpInput,
  officialDomains: Record<string, string[]>
): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (fullName.length < 2) {
    return { success: false, error: 'Please enter your full legal or professional name.' };
  }

  if (!email || !email.includes('@') || !email.includes('.')) {
    return { success: false, error: 'Please enter a valid email address.' };
  }

  const strength = evaluatePasswordStrength(password);
  if (!strength.meetsMinimum) {
    return {
      success: false,
      error: `Your password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }

  const duplicate = existingUsers.some((u) => u.email === email);
  if (duplicate) {
    return { success: false, error: 'An account with that email address already exists. Try signing in instead.' };
  }

  let company: string | undefined;
  if (input.accountType === 'hr') {
    const companyMatch = matchOfficialCompany(email, officialDomains);
    if (!companyMatch.company) {
      return { success: false, error: companyMatch.error };
    }
    company = companyMatch.company;
  }

  const saltHex = generateSalt();
  const passwordHashHex = await derivePasswordHash(password, saltHex);

  const newUser: UserAccount = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fullName,
    email,
    accountType: input.accountType,
    company,
    saltHex,
    passwordHashHex,
    createdAt: new Date().toISOString(),
  };

  return { success: true, user: newUser };
}

/**
 * Checks if a login attempt is currently locked out.
 */
export function checkLockout(
  record: LoginAttemptRecord | undefined,
  now = Date.now()
): { isLocked: boolean; remainingSeconds: number } {
  if (!record || !record.lockedUntil) {
    return { isLocked: false, remainingSeconds: 0 };
  }

  if (record.lockedUntil > now) {
    const remainingSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return { isLocked: true, remainingSeconds };
  }

  return { isLocked: false, remainingSeconds: 0 };
}

/**
 * Updates the failed attempt record after a bad login.
 */
export function recordFailedAttempt(
  record: LoginAttemptRecord | undefined,
  now = Date.now()
): LoginAttemptRecord {
  const currentCount = record ? record.count + 1 : 1;
  let lockedUntil: number | null = null;

  if (currentCount >= MAX_FAILED_ATTEMPTS) {
    lockedUntil = now + LOCKOUT_DURATION_MS;
  }

  return {
    count: currentCount,
    lockedUntil,
  };
}

/**
 * Authenticates a user against stored user accounts using PBKDF2 and constant-time check.
 */
export async function authenticateUser(
  existingUsers: UserAccount[],
  emailInput: string,
  passwordInput: string,
  lockoutRecord?: LoginAttemptRecord,
  now = Date.now()
): Promise<{
  success: boolean;
  user?: UserAccount;
  error?: string;
  updatedLockout?: LoginAttemptRecord;
}> {
  const lockout = checkLockout(lockoutRecord, now);
  if (lockout.isLocked) {
    return {
      success: false,
      error: `Too many unsuccessful attempts. Please wait ${lockout.remainingSeconds} seconds before trying again.`,
      updatedLockout: lockoutRecord,
    };
  }

  const cleanEmail = emailInput.trim().toLowerCase();
  const user = existingUsers.find((u) => u.email === cleanEmail);

  if (!user) {
    const updated = recordFailedAttempt(lockoutRecord, now);
    return {
      success: false,
      error: "That email and password don't match.",
      updatedLockout: updated,
    };
  }

  const testHash = await derivePasswordHash(passwordInput, user.saltHex);
  const isValid = timingSafeEqualHex(testHash, user.passwordHashHex);

  if (!isValid) {
    const updated = recordFailedAttempt(lockoutRecord, now);
    return {
      success: false,
      error: "That email and password don't match.",
      updatedLockout: updated,
    };
  }

  // Success: reset attempts
  return {
    success: true,
    user,
    updatedLockout: { count: 0, lockedUntil: null },
  };
}

/**
 * Creates an active authentication session.
 */
export function createSession(user: UserAccount, now = Date.now()): AuthSession {
  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      accountType: user.accountType,
      company: user.company,
      createdAt: user.createdAt,
    },
    isSample: false,
    expiresAt: now + SESSION_IDLE_TIMEOUT_MS,
    lastActivityAt: now,
  };
}

/**
 * Creates an ephemeral sample session for judges and reviewers.
 */
export function createSampleSession(accountType: AccountType, now = Date.now()): AuthSession {
  if (accountType === 'hr') {
    return {
      user: {
        id: 'sample-hr-google',
        fullName: 'Sarah Jenkins',
        email: 'sarah.jenkins@google.com',
        accountType: 'hr',
        company: 'Google',
      },
      isSample: true,
      expiresAt: now + SESSION_IDLE_TIMEOUT_MS,
      lastActivityAt: now,
    };
  }

  return {
    user: {
      id: 'sample-candidate-aarav',
      fullName: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      accountType: 'candidate',
    },
    isSample: true,
    expiresAt: now + SESSION_IDLE_TIMEOUT_MS,
    lastActivityAt: now,
  };
}

/**
 * Checks if a session has expired due to idle timeout.
 */
export function isSessionExpired(session: AuthSession | null, now = Date.now()): boolean {
  if (!session) return true;
  return now >= session.expiresAt;
}

/**
 * Checks if a session is about to expire (within warning window).
 */
export function isSessionWarning(session: AuthSession | null, now = Date.now()): boolean {
  if (!session) return false;
  const remaining = session.expiresAt - now;
  return remaining > 0 && remaining <= SESSION_WARNING_THRESHOLD_MS;
}

/**
 * Extends session expiry on user activity.
 */
export function touchSession(session: AuthSession, now = Date.now()): AuthSession {
  return {
    ...session,
    expiresAt: now + SESSION_IDLE_TIMEOUT_MS,
    lastActivityAt: now,
  };
}

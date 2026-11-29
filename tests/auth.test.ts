/**
 * @file tests/auth.test.ts
 * Comprehensive unit tests for HireProof simulated authentication, PBKDF2 key derivation,
 * constant-time verification, rate-limit lockouts, and domain-bound HR authorization.
 */

import { describe, it, expect } from 'vitest';
import {
  generateSalt,
  derivePasswordHash,
  timingSafeEqualHex,
  evaluatePasswordStrength,
  registerUser,
  authenticateUser,
  checkLockout,
  createSampleSession,
  isSessionExpired,
  isSessionWarning,
  touchSession,
  type LoginAttemptRecord,
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_DURATION_MS,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_WARNING_THRESHOLD_MS,
} from '../src/core/auth';
import type { UserAccount } from '../src/types';
import { OFFICIAL_DOMAINS } from '../src/data/seed';

describe('Authentication & Security (src/core/auth.ts)', () => {
  it('generates random 16-byte hex salts that differ per call', () => {
    const salt1 = generateSalt();
    const salt2 = generateSalt();
    expect(salt1).toHaveLength(32); // 16 bytes = 32 hex chars
    expect(salt2).toHaveLength(32);
    expect(salt1).not.toBe(salt2);
  });

  it('PBKDF2 hash differs per user due to random salt even with the same password', async () => {
    const pwd = 'CorrectHorseBattery123!';
    const saltA = generateSalt();
    const saltB = generateSalt();

    const hashA = await derivePasswordHash(pwd, saltA);
    const hashB = await derivePasswordHash(pwd, saltB);

    expect(hashA).toHaveLength(64); // SHA-256 = 32 bytes = 64 hex chars
    expect(hashB).toHaveLength(64);
    expect(hashA).not.toBe(hashB);
  });

  it('correct password verifies successfully; incorrect password fails', async () => {
    const users: UserAccount[] = [];
    const reg = await registerUser(
      users,
      {
        fullName: 'Jane Doe',
        email: 'jane@example.com',
        password: 'SecurePassword123#',
        accountType: 'candidate',
      },
      OFFICIAL_DOMAINS
    );

    expect(reg.success).toBe(true);
    expect(reg.user).toBeDefined();
    const registeredUser = reg.user!;
    users.push(registeredUser);

    // Verify plaintext password is NEVER stored in user record
    expect((registeredUser as unknown as { password?: string }).password).toBeUndefined();
    expect(registeredUser.passwordHashHex).toBeDefined();
    expect(registeredUser.saltHex).toBeDefined();

    // Authenticate with correct password
    const authSuccess = await authenticateUser(users, 'jane@example.com', 'SecurePassword123#');
    expect(authSuccess.success).toBe(true);
    expect(authSuccess.user?.email).toBe('jane@example.com');

    // Authenticate with wrong password
    const authFail = await authenticateUser(users, 'jane@example.com', 'WrongPassword123#');
    expect(authFail.success).toBe(false);
    expect(authFail.error).toBe("That email and password don't match.");
  });

  it('performs constant-time hex comparison safely', () => {
    expect(timingSafeEqualHex('abcdef', 'abcdef')).toBe(true);
    expect(timingSafeEqualHex('abcdef', 'abcdeg')).toBe(false);
    expect(timingSafeEqualHex('abc', 'abcd')).toBe(false);
  });

  it('evaluates password strength and enforces 10-character minimum', () => {
    const short = evaluatePasswordStrength('Ab1!');
    expect(short.meetsMinimum).toBe(false);
    expect(short.feedback).toContain('Use at least 10 characters');

    const tenSimple = evaluatePasswordStrength('abcdefghij');
    expect(tenSimple.meetsMinimum).toBe(true);

    const strong = evaluatePasswordStrength('ComplexP@ssw0rd2026!');
    expect(strong.meetsMinimum).toBe(true);
    expect(strong.score).toBeGreaterThanOrEqual(3);
    expect(['Good', 'Strong']).toContain(strong.label);
  });

  it('rejects HR registration with freemail or unknown domains and accepts official registry domains', async () => {
    const users: UserAccount[] = [];

    // Freemail rejection
    const freemail = await registerUser(
      users,
      {
        fullName: 'HR Person',
        email: 'hr.google@gmail.com',
        password: 'SecurePassword123#',
        accountType: 'hr',
      },
      OFFICIAL_DOMAINS
    );
    expect(freemail.success).toBe(false);
    expect(freemail.error).toContain('free webmail');

    // Unknown domain rejection
    const unknownDomain = await registerUser(
      users,
      {
        fullName: 'HR Person',
        email: 'hr@random-unverified-biz.org',
        password: 'SecurePassword123#',
        accountType: 'hr',
      },
      OFFICIAL_DOMAINS
    );
    expect(unknownDomain.success).toBe(false);
    expect(unknownDomain.error).toContain('verified company registry');

    // Official domain acceptance (e.g. Google)
    const validHr = await registerUser(
      users,
      {
        fullName: 'Sarah Jenkins',
        email: 'sarah.jenkins@google.com',
        password: 'SecurePassword123#',
        accountType: 'hr',
      },
      OFFICIAL_DOMAINS
    );
    expect(validHr.success).toBe(true);
    expect(validHr.user?.company).toBe('Google');
    expect(validHr.user?.accountType).toBe('hr');
  });

  it('allows candidate registration with any valid email', async () => {
    const users: UserAccount[] = [];
    const res = await registerUser(
      users,
      {
        fullName: 'Alex Candidate',
        email: 'alex.candidate@gmail.com',
        password: 'SecurePassword123#',
        accountType: 'candidate',
      },
      OFFICIAL_DOMAINS
    );
    expect(res.success).toBe(true);
    expect(res.user?.accountType).toBe('candidate');
    expect(res.user?.company).toBeUndefined();
  });

  it('enforces 60-second rate-limit lockout after 5 consecutive failed attempts', async () => {
    const users: UserAccount[] = [];
    await registerUser(
      users,
      {
        fullName: 'Bob Smith',
        email: 'bob@example.com',
        password: 'CorrectPassword123!',
        accountType: 'candidate',
      },
      OFFICIAL_DOMAINS
    );

    let lockoutRecord: LoginAttemptRecord | undefined;
    for (let i = 1; i <= MAX_FAILED_ATTEMPTS; i++) {
      const res = await authenticateUser(users, 'bob@example.com', 'BadPassword!', lockoutRecord);
      expect(res.success).toBe(false);
      lockoutRecord = res.updatedLockout;
    }

    expect(lockoutRecord).toBeDefined();
    expect(lockoutRecord?.count).toBe(5);

    // Verify lockout is active
    const now = Date.now();
    const lockCheck = checkLockout(lockoutRecord, now);
    expect(lockCheck.isLocked).toBe(true);
    expect(lockCheck.remainingSeconds).toBeGreaterThan(0);
    expect(lockCheck.remainingSeconds).toBeLessThanOrEqual(60);

    // Authentication blocked while locked out
    const blockedRes = await authenticateUser(users, 'bob@example.com', 'CorrectPassword123!', lockoutRecord);
    expect(blockedRes.success).toBe(false);
    expect(blockedRes.error).toContain('wait');

    // Simulating time passage past cooldown
    const futureTime = now + LOCKOUT_DURATION_MS + 1000;
    const recoveredCheck = checkLockout(lockoutRecord, futureTime);
    expect(recoveredCheck.isLocked).toBe(false);
    expect(recoveredCheck.remainingSeconds).toBe(0);
  });

  it('handles session lifecycle: creation, warning window, touch, and expiration', () => {
    const sample = createSampleSession('candidate');
    expect(sample.user.fullName).toBe('Aarav Sharma');
    expect(sample.isSample).toBe(true);

    const now = Date.now();
    expect(isSessionExpired(sample, now)).toBe(false);
    expect(isSessionWarning(sample, now)).toBe(false);

    // 26 minutes later: inside the warning window (25-30 mins)
    const warningTime = now + (SESSION_IDLE_TIMEOUT_MS - SESSION_WARNING_THRESHOLD_MS + 60000);
    expect(isSessionWarning(sample, warningTime)).toBe(true);
    expect(isSessionExpired(sample, warningTime)).toBe(false);

    // Touching the session at warningTime refreshes the idle timeout
    const touched = touchSession(sample, warningTime);
    expect(touched.expiresAt).toBeGreaterThan(sample.expiresAt);
    expect(isSessionWarning(touched, warningTime)).toBe(false);

    // After the new expiration: expired
    const expiredTime = touched.expiresAt + 1000;
    expect(isSessionExpired(touched, expiredTime)).toBe(true);
  });
});

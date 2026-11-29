/**
 * @file src/store/useAuth.ts
 * React hook and state container for HireProof authentication.
 * Coordinates users in localStorage, active session in sessionStorage,
 * Firebase Google Auth with popup/redirect fallback, 1-Click Judge Guest Mode,
 * dynamic role switching, rate-limit lockouts, and idle expiration warnings.
 */

import { useState, useEffect, useCallback } from 'react';
import type { UserAccount, AuthSession, AccountType } from '../types';
import {
  authenticateUser,
  registerUser,
  createSession,
  createSampleSession,
  isSessionExpired,
  isSessionWarning,
  touchSession,
  checkLockout,
  type LoginAttemptRecord,
  type SignUpInput,
} from '../core/auth';
import {
  signInWithGoogle as firebaseGoogleSignIn,
  signOutFromFirebase,
  onFirebaseAuthStateChange,
  handleGoogleRedirectResult,
} from '../core/firebaseAuth';
import { FREE_EMAIL_DOMAINS, getEmailDomain } from '../core/domainRules';
import { OFFICIAL_DOMAINS } from '../data/seed';

const STORAGE_USERS = 'hireproof_users';
const STORAGE_SESSION = 'hireproof_session';
const STORAGE_LOCKOUT = 'hireproof_lockout';

// In-memory fallbacks
const memoryStore: Record<string, string> = {};

function safeStorageGet(storage: Storage | null, key: string): string | null {
  try {
    if (storage) return storage.getItem(key);
  } catch {
    // blocked or disabled
  }
  return memoryStore[key] || null;
}

function safeStorageSet(storage: Storage | null, key: string, value: string): void {
  try {
    if (storage) storage.setItem(key, value);
  } catch {
    // quota exceeded or disabled
  }
  memoryStore[key] = value;
}

function safeStorageRemove(storage: Storage | null, key: string): void {
  try {
    if (storage) storage.removeItem(key);
  } catch {
    // blocked
  }
  delete memoryStore[key];
}

function loadUsers(): UserAccount[] {
  const raw = safeStorageGet(typeof window !== 'undefined' ? window.localStorage : null, STORAGE_USERS);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // parse error
    }
  }
  return [];
}

function loadSession(): AuthSession | null {
  const raw = safeStorageGet(typeof window !== 'undefined' ? window.sessionStorage : null, STORAGE_SESSION);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.user && !isSessionExpired(parsed)) {
        return parsed;
      }
    } catch {
      // parse error
    }
  }
  return null;
}

function loadLockout(): LoginAttemptRecord | undefined {
  const raw = safeStorageGet(typeof window !== 'undefined' ? window.localStorage : null, STORAGE_LOCKOUT);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      // parse error
    }
  }
  return undefined;
}

export function useAuth() {
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const [users, setUsers] = useState<UserAccount[]>(() => loadUsers());
  const [lockout, setLockout] = useState<LoginAttemptRecord | undefined>(() => loadLockout());
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);
  const [isSessionExpiringSoon, setIsSessionExpiringSoon] = useState<boolean>(false);

  // Sync users to storage
  const saveUsers = useCallback((newUsers: UserAccount[]) => {
    setUsers(newUsers);
    safeStorageSet(
      typeof window !== 'undefined' ? window.localStorage : null,
      STORAGE_USERS,
      JSON.stringify(newUsers)
    );
  }, []);

  // Sync session to storage
  const saveSession = useCallback((newSession: AuthSession | null) => {
    setSession(newSession);
    const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    if (newSession) {
      safeStorageSet(storage, STORAGE_SESSION, JSON.stringify(newSession));
    } else {
      safeStorageRemove(storage, STORAGE_SESSION);
    }
  }, []);

  // Sync lockout to storage
  const saveLockout = useCallback((record: LoginAttemptRecord | undefined) => {
    setLockout(record);
    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    if (record) {
      safeStorageSet(storage, STORAGE_LOCKOUT, JSON.stringify(record));
    } else {
      safeStorageRemove(storage, STORAGE_LOCKOUT);
    }
  }, []);

  // Firebase auth listener & redirect handler
  useEffect(() => {
    // Handle redirect result if user returned from Google redirect flow
    handleGoogleRedirectResult()
      .then((res) => {
        if (res && res.success && res.user) {
          const fbUser = res.user;
          const email = fbUser.email || '';
          const domain = getEmailDomain(email);
          let company: string | undefined = undefined;
          let accountType: AccountType = 'candidate';

          if (fbUser.emailVerified === true && domain && !FREE_EMAIL_DOMAINS.has(domain)) {
            for (const [comp, domains] of Object.entries(OFFICIAL_DOMAINS)) {
              if (domains.includes(domain)) {
                company = comp;
                accountType = 'hr';
                break;
              }
            }
          }

          const newSession: AuthSession = {
            user: {
              id: fbUser.uid,
              fullName: fbUser.displayName || email.split('@')[0] || 'Google User',
              email: email,
              accountType: accountType,
              company: company,
              photoURL: fbUser.photoURL || undefined,
              isGoogle: true,
              isGuest: false,
            },
            isGoogle: true,
            isSample: false,
            isGuest: false,
            expiresAt: Date.now() + 24 * 60 * 60 * 1000,
            lastActivityAt: Date.now(),
          };
          saveSession(newSession);
        }
      })
      .catch(() => {
        // Safe to ignore redirect checks when not in active redirect
      });

    // Subscribe to Firebase Auth state
    const unsubscribe = onFirebaseAuthStateChange((fbUser) => {
      if (!fbUser && session?.isGoogle) {
        saveSession(null);
      }
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [session?.isGoogle, saveSession]);

  // Periodic heartbeat checking session expiry and lockout countdown
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();

      // Check session
      if (session) {
        if (isSessionExpired(session, now)) {
          saveSession(null);
          setIsSessionExpiringSoon(false);
        } else {
          setIsSessionExpiringSoon(isSessionWarning(session, now));
        }
      } else {
        setIsSessionExpiringSoon(false);
      }

      // Check lockout countdown
      const lockStatus = checkLockout(lockout, now);
      setLockoutSeconds(lockStatus.remainingSeconds);
    }, 1000);

    return () => clearInterval(interval);
  }, [session, lockout, saveSession]);

  // Sign in handler (password-based)
  const signIn = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    const res = await authenticateUser(users, email, password, lockout);
    if (res.updatedLockout) {
      saveLockout(res.updatedLockout);
      const lockCheck = checkLockout(res.updatedLockout);
      setLockoutSeconds(lockCheck.remainingSeconds);
    }

    if (!res.success || !res.user) {
      return { success: false, error: res.error };
    }

    const newSession = createSession(res.user);
    saveSession(newSession);
    return { success: true };
  };

  // Sign up handler (password-based)
  const signUp = async (input: SignUpInput): Promise<{ success: boolean; error?: string }> => {
    const res = await registerUser(users, input, OFFICIAL_DOMAINS);
    if (!res.success || !res.user) {
      return { success: false, error: res.error };
    }

    const updatedUsers = [...users, res.user];
    saveUsers(updatedUsers);

    // Auto sign in after successful registration
    const newSession = createSession(res.user);
    saveSession(newSession);
    return { success: true };
  };

  // Google Sign-In with Firebase Auth
  const signInWithGoogle = async (): Promise<{
    success: boolean;
    cancelled?: boolean;
    error?: string;
  }> => {
    const res = await firebaseGoogleSignIn();
    if (!res.success || !res.user) {
      return {
        success: false,
        cancelled: res.cancelled,
        error: res.error || 'Failed to authenticate with Google.',
      };
    }

    const fbUser = res.user;
    const email = fbUser.email || '';
    const domain = getEmailDomain(email);
    let company: string | undefined = undefined;
    let accountType: AccountType = 'candidate';

    // Corporate domain detection (requires verified email from Google)
    if (fbUser.emailVerified === true && domain && !FREE_EMAIL_DOMAINS.has(domain)) {
      for (const [comp, domains] of Object.entries(OFFICIAL_DOMAINS)) {
        if (domains.includes(domain)) {
          company = comp;
          accountType = 'hr';
          break;
        }
      }
    }

    const googleSession: AuthSession = {
      user: {
        id: fbUser.uid,
        fullName: fbUser.displayName || email.split('@')[0] || 'Google User',
        email: email,
        accountType: accountType,
        company: company,
        photoURL: fbUser.photoURL || undefined,
        isGoogle: true,
        isGuest: false,
      },
      isGoogle: true,
      isSample: false,
      isGuest: false,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      lastActivityAt: Date.now(),
    };

    saveSession(googleSession);
    return { success: true };
  };

  // 1-Click Demo Guest Mode for Hackathon Judges & Evaluators
  const signInAsGuest = (role: AccountType = 'candidate', companyName = 'Google'): AuthSession => {
    const guestSession: AuthSession = {
      user: {
        id: 'judge-' + Math.random().toString(36).substring(2, 8),
        fullName: 'Hackathon Judge (Guest)',
        email: 'judge.evaluator@hireproof-demo.internal',
        accountType: role,
        company: role === 'hr' ? companyName : undefined,
        photoURL: undefined,
        isGoogle: false,
        isGuest: true,
      },
      isSample: true,
      isGuest: true,
      isGoogle: false,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      lastActivityAt: Date.now(),
    };

    saveSession(guestSession);
    return guestSession;
  };

  // Smooth Role Switcher (Candidate <-> HR Verifier)
  const switchUserRole = (newRole: AccountType, targetCompany?: string) => {
    if (!session) return;
    const updatedUser = {
      ...session.user,
      accountType: newRole,
      company: newRole === 'hr' ? (targetCompany || session.user.company || 'Google') : undefined,
    };
    const updatedSession: AuthSession = {
      ...session,
      user: updatedUser,
      lastActivityAt: Date.now(),
    };
    saveSession(updatedSession);
  };

  // Sample session login for reviewers/judges (legacy compatibility)
  const signInAsSample = (accountType: AccountType) => {
    const sample = createSampleSession(accountType);
    saveSession(sample);
  };

  // Sign out handler
  const signOut = () => {
    saveSession(null);
    setIsSessionExpiringSoon(false);
    signOutFromFirebase().catch(() => {});
  };

  // Extend active session
  const extendSession = () => {
    if (!session) return;
    const refreshed = touchSession(session);
    saveSession(refreshed);
    setIsSessionExpiringSoon(false);
  };

  return {
    session,
    isAuthenticated: !!session && !isSessionExpired(session),
    user: session?.user || null,
    isSample: !!session?.isSample,
    isGuest: !!session?.isGuest || !!session?.user?.isGuest,
    isGoogle: !!session?.isGoogle || !!session?.user?.isGoogle,
    isSessionExpiringSoon,
    lockoutSeconds,
    signIn,
    signUp,
    signInWithGoogle,
    signInAsGuest,
    switchUserRole,
    signInAsSample,
    signOut,
    extendSession,
  };
}

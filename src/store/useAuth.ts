/**
 * @file src/store/useAuth.ts
 * React hook and state container for HireProof authentication.
 * Coordinates users in localStorage, active session in sessionStorage,
 * rate-limit lockouts, and idle expiration warnings.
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

  // Sign in handler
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

  // Sign up handler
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

  // Sample session login for reviewers/judges
  const signInAsSample = (accountType: AccountType) => {
    const sample = createSampleSession(accountType);
    saveSession(sample);
  };

  // Sign out handler
  const signOut = () => {
    saveSession(null);
    setIsSessionExpiringSoon(false);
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
    isSessionExpiringSoon,
    lockoutSeconds,
    signIn,
    signUp,
    signInAsSample,
    signOut,
    extendSession,
  };
}

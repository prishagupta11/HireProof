/**
 * @file tests/hackathonUpgrade.test.tsx
 * Verification tests for Firebase Google Authentication integration in HireProof.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';
import { signInWithGoogle, FIREBASE_CONFIG } from '../src/core/firebaseAuth';

// Mock Firebase Auth for testing popup flows
vi.mock('firebase/auth', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('firebase/auth');
  return {
    ...actual,
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    getRedirectResult: vi.fn().mockResolvedValue(null),
    signOut: vi.fn().mockResolvedValue(undefined),
    onAuthStateChanged: vi.fn((_auth, callback) => {
      callback(null);
      return () => {};
    }),
  };
});

describe('Firebase Google Authentication', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(null, '', '/');
    }
    vi.clearAllMocks();
  });

  it('Firebase Auth is configured for Google Cloud project hireproof-2026', () => {
    expect(FIREBASE_CONFIG.projectId).toBe('hireproof-2026');
    expect(FIREBASE_CONFIG.authDomain).toBe('hireproof-2026.firebaseapp.com');
    expect(FIREBASE_CONFIG.apiKey).toBeDefined();
    expect(FIREBASE_CONFIG.appId).toContain('523114367994');
  });

  it('Google Auth gracefully handles popup-closed-by-user and unauthorized-domain', async () => {
    const authModule = await import('firebase/auth');

    (authModule.signInWithPopup as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce({
      code: 'auth/popup-closed-by-user',
      message: 'The popup has been closed by the user.',
    });

    const res1 = await signInWithGoogle();
    expect(res1.success).toBe(false);
    expect(res1.cancelled).toBe(true);
    expect(res1.error).toContain('Google authentication window was closed');

    (authModule.signInWithPopup as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce({
      code: 'auth/unauthorized-domain',
      message: 'Unauthorized domain.',
    });

    const res2 = await signInWithGoogle();
    expect(res2.success).toBe(false);
    expect(res2.error).toContain('hireproof-2026.web.app is authorized');
  });

  it('Sign in page displays Google Sign-In button without altering the editorial UI', async () => {
    render(<App />);

    // Navigate to Sign In page
    const signInNavBtn = screen.getByRole('button', { name: /^Sign in$/i });
    fireEvent.click(signInNavBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sign in with Google/i })).toBeDefined();
    });
  });
});

/**
 * @file src/core/firebaseAuth.ts
 * Firebase Authentication integration for HireProof.
 * Configured for Google Cloud project 'hireproof-2026'.
 * Provides Google Auth Provider popup/redirect workflows, graceful popup blocker fallback,
 * comprehensive error mapping, and onAuthStateChanged listener.
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type Auth,
  type User,
  type Unsubscribe,
} from 'firebase/auth';

export const FIREBASE_CONFIG = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
};

// Singleton Firebase instances with safe browser/SSR guard
let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    if (getApps().length > 0) {
      appInstance = getApps()[0];
    } else {
      appInstance = initializeApp(FIREBASE_CONFIG);
    }
  }
  return appInstance;
}

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    const app = getFirebaseApp();
    authInstance = getAuth(app);
  }
  return authInstance;
}

export function getGoogleProvider(): GoogleAuthProvider {
  if (!googleProviderInstance) {
    googleProviderInstance = new GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({
      prompt: 'select_account',
    });
  }
  return googleProviderInstance;
}

export interface GoogleAuthResult {
  success: boolean;
  user?: User;
  cancelled?: boolean;
  error?: string;
}

/**
 * Initiates Google Sign-In via popup with clean fallback to redirect if popups are blocked.
 * Handles known Firebase error codes:
 * - auth/popup-closed-by-user: user deliberately cancelled
 * - auth/unauthorized-domain: domain whitelist configuration notice
 * - auth/popup-blocked: attempts fallback to redirect
 */
export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  const auth = getFirebaseAuth();
  const provider = getGoogleProvider();

  try {
    const result = await signInWithPopup(auth, provider);
    return {
      success: true,
      user: result.user,
    };
  } catch (err: unknown) {
    const error = err as { code?: string; message?: string };
    const code = error?.code || '';

    // If popup was blocked by browser, try redirect fallback
    if (code === 'auth/popup-blocked') {
      try {
        await signInWithRedirect(auth, provider);
        return {
          success: false,
          error: 'Redirecting to Google sign-in...',
        };
      } catch (redirectErr: unknown) {
        const rErr = redirectErr as { message?: string };
        return {
          success: false,
          error: rErr.message || 'Popup was blocked and redirect sign-in failed.',
        };
      }
    }

    if (code === 'auth/popup-closed-by-user') {
      return {
        success: false,
        cancelled: true,
        error: 'Sign-in cancelled. The Google authentication window was closed.',
      };
    }

    if (code === 'auth/unauthorized-domain') {
      return {
        success: false,
        error:
          'This domain is not authorized in Firebase Auth. In the Firebase console, add this domain to Authorized Domains (hireproof-2026.web.app is authorized).',
      };
    }

    if (code === 'auth/cancelled-popup-request') {
      return {
        success: false,
        cancelled: true,
        error: 'Only one sign-in request can be processed at a time.',
      };
    }

    return {
      success: false,
      error: error.message || 'Google sign-in encountered an unexpected error.',
    };
  }
}

/**
 * Handles redirect result on page load if signInWithRedirect was used.
 */
export async function handleGoogleRedirectResult(): Promise<GoogleAuthResult | null> {
  try {
    const auth = getFirebaseAuth();
    const result = await getRedirectResult(auth);
    if (result && result.user) {
      return {
        success: true,
        user: result.user,
      };
    }
    return null;
  } catch (err: unknown) {
    const error = err as { message?: string };
    return {
      success: false,
      error: error.message || 'Failed to complete redirect sign-in.',
    };
  }
}

/**
 * Signs the user out from Firebase Auth.
 */
export async function signOutFromFirebase(): Promise<void> {
  try {
    const auth = getFirebaseAuth();
    await firebaseSignOut(auth);
  } catch {
    // Continue cleanly if already signed out
  }
}

/**
 * Subscribes to Firebase Auth state changes.
 */
export function onFirebaseAuthStateChange(callback: (user: User | null) => void): Unsubscribe {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, callback);
}

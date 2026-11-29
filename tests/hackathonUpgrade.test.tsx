/**
 * @file tests/hackathonUpgrade.test.tsx
 * Hackathon evaluation verification tests for HireProof:
 *  - Firebase Google Auth and error handling (popup-closed, unauthorized-domain)
 *  - 1-Click Judge Guest Mode (instant evaluation, no login required)
 *  - Dynamic Role Switcher (Candidate <-> HR Verifier)
 *  - 1-Click Sample Offer Testing presets ("Test Valid Offer Sample" and "Test Fake / Duplicate Offer Sample")
 *  - Interactive Consent-based sharing live preview and toast confirmation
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
      // Simulate unauthenticated initially
      callback(null);
      return () => {};
    }),
  };
});

describe('Hackathon Upgrade: Firebase Google Auth, Judge Mode & Interactive UI', () => {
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

    // 1. Test popup-closed-by-user
    (authModule.signInWithPopup as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce({
      code: 'auth/popup-closed-by-user',
      message: 'The popup has been closed by the user.',
    });

    const res1 = await signInWithGoogle();
    expect(res1.success).toBe(false);
    expect(res1.cancelled).toBe(true);
    expect(res1.error).toContain('Google authentication window was closed');

    // 2. Test auth/unauthorized-domain
    (authModule.signInWithPopup as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce({
      code: 'auth/unauthorized-domain',
      message: 'Unauthorized domain.',
    });

    const res2 = await signInWithGoogle();
    expect(res2.success).toBe(false);
    expect(res2.error).toContain('hireproof-2026.web.app is authorized');
  });

  it('1-Click "Continue as Demo Guest (No Login Required)" instantly activates Judge Demo Mode', async () => {
    render(<App />);

    // Click Demo Guest button from landing hero
    const guestBtn = screen.getByRole('button', {
      name: /Continue as Demo Guest No Login Required/i,
    });
    expect(guestBtn).toBeDefined();
    fireEvent.click(guestBtn);

    // Verify session activates immediately with Judge Demo Mode banner
    await waitFor(() => {
      expect(screen.getByText(/Judge Demo Mode/i)).toBeDefined();
      expect(screen.getAllByText(/Hackathon Judge \(Guest\)/i).length).toBeGreaterThan(0);
    });

    // Verify Candidate view is displayed
    expect(screen.getByRole('heading', { level: 1, name: /Paste your offer letter/i })).toBeDefined();
  });

  it('Role Switcher enables seamless switching between Candidate and HR Verifier views', async () => {
    render(<App />);

    // Activate guest mode
    fireEvent.click(screen.getByRole('button', { name: /Continue as Demo Guest No Login Required/i }));

    await waitFor(() => {
      expect(screen.getByText(/Judge Demo Mode/i)).toBeDefined();
    });

    // Find and click the role switcher button
    const switchBtns = screen.getAllByRole('button', {
      name: /Switch role to HR Verifier/i,
    });
    fireEvent.click(switchBtns[0]);

    // Verify user is now in HR Verifier view
    await waitFor(() => {
      expect(screen.getAllByText(/Corporate HR for Google/i).length).toBeGreaterThan(0);
      expect(screen.getByRole('heading', { level: 2, name: /HR Offer Verification/i })).toBeDefined();
    });

    // Switch back to Candidate view
    const switchBackBtns = screen.getAllByRole('button', {
      name: /Switch role to Candidate/i,
    });
    fireEvent.click(switchBackBtns[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Paste your offer letter/i })).toBeDefined();
    });
  });

  it('1-Click "Test Valid Offer Sample" preset populates verified offer and scores ~96-100%', async () => {
    render(<App />);

    // Navigate to Check screen
    fireEvent.click(screen.getByRole('button', { name: /Check my offer letter/i }));

    // Find and click "Test Valid Offer Sample"
    const validPresetBtn = await screen.findByRole('button', { name: /Test Valid Offer Sample/i });
    fireEvent.click(validPresetBtn);

    // Assert inputs populated with Google and legitimate email
    await waitFor(() => {
      const companyInput = screen.getByLabelText(/Company/i) as HTMLInputElement;
      const emailInput = screen.getByLabelText(/Sender email/i) as HTMLInputElement;
      expect(companyInput.value).toContain('Google');
      expect(emailInput.value).toBe('recruitment@google.com');
    });

    // Submit and assert verified verdict
    const submitBtn = screen.getByRole('button', { name: /Check this offer/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/This offer looks genuine\./i)).toBeDefined();
      expect(screen.getAllByText(/100/i).length).toBeGreaterThan(0);
    });
  });

  it('1-Click "Test Fake / Duplicate Offer Sample" preset triggers Duplicate Hash Alert & Fraud Flag', async () => {
    render(<App />);

    // Navigate to Check screen
    fireEvent.click(screen.getByRole('button', { name: /Check my offer letter/i }));

    // Find and click "Test Fake / Duplicate Offer Sample"
    const fakePresetBtn = await screen.findByRole('button', { name: /Test Fake \/ Duplicate Offer Sample/i });
    fireEvent.click(fakePresetBtn);

    // Wait for text and metadata inputs to populate
    await waitFor(() => {
      const textarea = screen.getByPlaceholderText(/Paste the complete text of your offer letter here\.\.\./i) as HTMLTextAreaElement;
      expect(textarea.value).toContain('Portal Baseline Archive');
      expect(screen.getByRole('button', { name: /Check this offer/i })).toBeDefined();
    });

    const submitBtn = screen.getByRole('button', { name: /Check this offer/i });
    fireEvent.click(submitBtn);

    // Verify duplicate offer alert is shown
    await waitFor(() => {
      expect(screen.getByText(/This offer is an exact duplicate of one already registered\./i)).toBeDefined();
      expect(screen.getByText(/Duplicate offer letter/i)).toBeDefined();
      expect(screen.getAllByText(/Already on file/i).length).toBeGreaterThan(0);
    }, { timeout: 4000 });
  });

  it('Interactive Consent Panel live toggles update Public Shared Card Preview in real time', async () => {
    render(<App />);

    // Navigate to Check screen and load valid sample
    fireEvent.click(screen.getByRole('button', { name: /Check my offer letter/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Test Valid Offer Sample/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Check this offer/i }));

    // Verify Consent section and Public Shared Card Preview render
    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Public Shared Card Preview/i })).toBeDefined();
    });

    // Test toggle "Mask Candidate Name"
    const maskNameSwitch = screen.getByLabelText(/Mask Candidate Name/i);
    expect(maskNameSwitch).toBeDefined();

    // Toggle switch
    fireEvent.click(maskNameSwitch);

    // Verify masked preview changes
    await waitFor(() => {
      expect(screen.getByText(/Candidate \(Confidential\)/i)).toBeDefined();
    });

    // Test "Copy Verification Link" button
    const copyLinkBtn = screen.getByRole('button', { name: /Copy Verification Link/i });
    expect(copyLinkBtn).toBeDefined();
  });
});

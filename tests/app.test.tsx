/**
 * @file tests/app.test.tsx
 * High-level integration tests for HireProof using React Testing Library.
 * Tests candidate verification workflow, HR verifier privacy masking, and public transparency views.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';

describe('HireProof Integration Test (React Testing Library)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('runs candidate verification via sample session: loads lookalike scenario and renders High Risk verdict with identifiers', async () => {
    render(<App />);

    // 1. Assert header title renders HireProof
    expect(screen.getByRole('heading', { level: 1, name: /HireProof/i })).toBeDefined();

    // 2. Start evaluation using sample candidate account
    const sampleCandidateBtn = screen.getByRole('button', {
      name: /Explore with a sample candidate account/i,
    });
    fireEvent.click(sampleCandidateBtn);

    // 3. Step 1: Open sample offer letter drawer if not already open
    const sampleAccordion = await screen.findByRole('button', {
      name: /Try a sample offer letter/i,
    });
    if (sampleAccordion.getAttribute('aria-expanded') !== 'true') {
      fireEvent.click(sampleAccordion);
    }

    // 4. Select Scenario 4 (Lookalike Domain)
    const lookalikeBtn = await screen.findByRole('button', {
      name: /4\. Lookalike Domain/i,
    });
    fireEvent.click(lookalikeBtn);

    // 5. Click "Next: Check details found" to proceed to Step 2
    const nextBtn = screen.getByRole('button', {
      name: /Next: Check details found/i,
    });
    await waitFor(() => {
      expect((nextBtn as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(nextBtn);

    // 6. Assert recruiter email input on Step 2 received the lookalike email
    const emailInput = screen.getByLabelText(/Recruiter email address/i) as HTMLInputElement;
    await waitFor(() => {
      expect(emailInput.value).toBe('hr@g00gle-hr.com');
    });

    // 7. Click "Run Smart Verification Engine"
    const verifyBtn = screen.getByRole('button', {
      name: /Run Smart Verification Engine/i,
    });
    await waitFor(() => {
      expect((verifyBtn as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(verifyBtn);

    // 8. Step 3: Assert High Risk verdict headline and lookalike concern are rendered
    await waitFor(() => {
      expect(screen.getAllByText(/High risk – do not share money or documents/i).length).toBeGreaterThan(0);
    });

    // 9. Assert copy of the rule finding is displayed
    await waitFor(() => {
      expect(screen.getByText(/Lookalike or spoofed email domain/i)).toBeDefined();
    });

    // 10. Assert Offer ID (reference code) and SHA-256 fingerprint copy buttons exist
    expect(screen.getByText(/Offer ID:/i)).toBeDefined();
    expect(screen.getByText(/Full SHA-256 Fingerprint:/i)).toBeDefined();
  });

  it('HR Verifier masks candidate identity according to candidate privacy settings', async () => {
    render(<App />);

    // Click sample HR session for Google
    const sampleHrBtn = screen.getByRole('button', {
      name: /Explore with a sample HR account \(Google\)/i,
    });
    fireEvent.click(sampleHrBtn);

    // Initial selected offer has consent.maskName: true (offer-google-seed-01)
    await waitFor(() => {
      expect(screen.getByText(/Candidate \(hidden per privacy settings\)/i)).toBeDefined();
      expect(screen.getByText(/Masked/i)).toBeDefined();
    });

    // Search input placeholder explains searching by offer reference or hash
    const searchInput = screen.getByPlaceholderText(/Search by offer reference.*or SHA-256 hash/i);
    expect(searchInput).toBeDefined();

    // Verifier badge reflects company affiliation
    expect(screen.getAllByText(/Google/i).length).toBeGreaterThan(0);
  });

  it('Public visitors can access the transparency ledger without signing in', async () => {
    render(<App />);

    // Click visitor link to browse public ledger
    const visitorLink = screen.getByRole('button', {
      name: /Browse the Public Transparency Ledger without signing in/i,
    });
    fireEvent.click(visitorLink);

    // Assert compensation benchmarks view renders
    await waitFor(() => {
      expect(screen.getByText(/Reference ranges \(illustrative\)/i)).toBeDefined();
      expect(screen.getByText(/Contributed by consenting candidates/i)).toBeDefined();
    });

    // Live consent-verified offers are displayed
    await waitFor(() => {
      const liveElements = screen.getAllByText(/2 live offers/i);
      expect(liveElements.length).toBeGreaterThan(0);
    });
  });
});

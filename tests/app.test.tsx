/**
 * @file tests/app.test.tsx
 * High-level integration tests for HireProof using React Testing Library.
 * Tests landing page presentation, check screen progressive disclosure,
 * sample letter cases, HR routing, candidate verification workflow, and privacy masking.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';
import { DEMO_SCENARIOS, DEMO_RAW_TEXTS } from '../src/data/seed';

describe('HireProof Integration Test (React Testing Library)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(null, '', '/');
    }
  });

  it('Landing page renders hero, example panel, blacklist table, and FAQ', async () => {
    render(<App />);

    // 1. Header wordmark renders HireProof
    expect(screen.getByRole('button', { name: /^HireProof$/i })).toBeDefined();

    // 2. Hero section renders H1 and primary actions
    const heroH1 = screen.getByRole('heading', {
      level: 1,
      name: /Got a job offer\? Check that it's real before you accept\./i,
    });
    expect(heroH1).toBeDefined();

    expect(screen.getByRole('button', { name: /Check my offer letter/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /I'm an HR professional verifying an offer/i })).toBeDefined();

    // 3. Static Example Result panel is present and labeled "Example"
    expect(screen.getByText(/^Example$/i)).toBeDefined();
    expect(screen.getByText(/hr@g00gle-hr.com/i)).toBeDefined();
    expect(screen.getAllByText(/High risk/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Score: 55 \/ 100/i)).toBeDefined();
    expect(screen.getByText(/The sender's domain imitates google\.com/i)).toBeDefined();
    expect(screen.getByText(/Salary is within the normal range/i)).toBeDefined();
    expect(screen.getByText(/All standard clauses are present/i)).toBeDefined();

    // 4. Recently confirmed scams table renders
    expect(screen.getByRole('heading', { name: /Recently confirmed scams/i })).toBeDefined();
    expect(screen.getByRole('table', { name: /Recently confirmed scams/i })).toBeDefined();

    // 5. Native FAQ questions render with exact wording
    expect(screen.getByText(/How can you check an offer without reading it\?/i)).toBeDefined();
    expect(screen.getByText(/What does the score mean\?/i)).toBeDefined();
    expect(screen.getByText(/Can a fake offer pass\?/i)).toBeDefined();
    expect(screen.getByText(/What if my recruiter uses a personal email\?/i)).toBeDefined();
  });

  it('Check screen progressive disclosure: textarea alone first, metadata appears on input, results appear on submit', async () => {
    render(<App />);

    // Navigate to Check screen via hero CTA
    const checkBtn = screen.getByRole('button', { name: /Check my offer letter/i });
    fireEvent.click(checkBtn);

    // State 1: Heading and privacy note are visible
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Paste your offer letter/i })).toBeDefined();
      expect(
        screen.getByText(/Your letter is checked locally in your browser\. Raw text is never sent to a server\./i)
      ).toBeDefined();
    });

    const textarea = screen.getByPlaceholderText(/Paste the complete text of your offer letter here\.\.\./i);
    expect(textarea).toBeDefined();

    // Metadata form and "Check this offer" button must NOT be present in State 1
    expect(screen.queryByText(/Here's what we found\. Correct anything that's wrong:/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Check this offer/i })).toBeNull();

    // State 2: Input genuine offer text to trigger metadata parsing
    fireEvent.change(textarea, {
      target: {
        value: DEMO_RAW_TEXTS.genuineGoogle,
      },
    });

    // Metadata review section and "Check this offer" button appear
    await waitFor(() => {
      expect(screen.getByText(/Here's what we found\. Correct anything that's wrong:/i)).toBeDefined();
      expect(screen.getByRole('button', { name: /Check this offer/i })).toBeDefined();
    });

    // Verify company and email were parsed into inputs
    const companyInput = screen.getByLabelText(/Company/i) as HTMLInputElement;
    const emailInput = screen.getByLabelText(/Sender email/i) as HTMLInputElement;
    expect(companyInput.value).toContain('Google');
    expect(emailInput.value).toBe('recruitment@google.com');

    // State 3: Click "Check this offer" to view results
    const submitBtn = screen.getByRole('button', { name: /Check this offer/i });
    fireEvent.click(submitBtn);

    // Leading verdict sentence renders
    await waitFor(() => {
      expect(screen.getByText(/This offer looks genuine\./i)).toBeDefined();
      expect(screen.getByText(/What to do next/i)).toBeDefined();
    });

    // Score and Reference code are present
    expect(screen.getByText(/Reference code/i)).toBeDefined();
    expect(screen.getByText(/SHA-256 fingerprint/i)).toBeDefined();
  });

  it('Sample letter menu loads all 6 cases correctly', async () => {
    render(<App />);

    // Navigate to Check screen
    fireEvent.click(screen.getByRole('button', { name: /Check my offer letter/i }));

    // Open sample letter menu
    const sampleMenuToggle = await screen.findByRole('button', { name: /Use a sample letter/i });
    fireEvent.click(sampleMenuToggle);

    // Assert all 6 scenarios exist in the menu
    for (const scenario of DEMO_SCENARIOS) {
      expect(screen.getByText(scenario.label)).toBeDefined();
    }

    // Load Scenario 4 (Lookalike Domain)
    const lookalikeScenario = DEMO_SCENARIOS.find((s) => s.id === 'demo-lookalike-google')!;
    const lookalikeBtn = screen.getByText(lookalikeScenario.label);
    fireEvent.click(lookalikeBtn);

    // Metadata inputs should be populated with lookalike scenario details
    await waitFor(() => {
      const emailInput = screen.getByLabelText(/Sender email/i) as HTMLInputElement;
      expect(emailInput.value).toBe('hr@g00gle-hr.com');
    });

    // Submit and assert lookalike verdict
    const submitBtn = screen.getByRole('button', { name: /Check this offer/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Be careful: the sender's email domain imitates google\.com\./i)).toBeDefined();
      expect(screen.getByText(/What worries us/i)).toBeDefined();
      expect(screen.getByText(/Lookalike or spoofed email domain/i)).toBeDefined();
    });
  });

  it('"I\'m an HR professional" link routes to sign-in or HR page', async () => {
    render(<App />);

    // Click link from landing hero
    const hrLink = screen.getByRole('button', { name: /I'm an HR professional verifying an offer/i });
    fireEvent.click(hrLink);

    // Unauthenticated user is taken to sign-in view with HR prompt
    await waitFor(() => {
      expect(
        screen.getByText(/Please sign in with your verified corporate HR account to access this area\./i)
      ).toBeDefined();
      expect(screen.getByRole('button', { name: /Explore with a sample HR account \(Google\)/i })).toBeDefined();
    });
  });

  it('HR Verifier masks candidate identity according to candidate privacy settings', async () => {
    render(<App />);

    // Navigate to sign-in page via nav (exact name)
    const signInNav = screen.getByRole('button', { name: /^Sign in$/i });
    fireEvent.click(signInNav);

    // Sign in as Sample HR (Google)
    const sampleHrBtn = await screen.findByRole('button', {
      name: /Explore with a sample HR account \(Google\)/i,
    });
    fireEvent.click(sampleHrBtn);

    // Verify candidate identity masking in HR table
    await waitFor(() => {
      expect(screen.getByText(/Candidate \(hidden per privacy settings\)/i)).toBeDefined();
      expect(screen.getByText(/Masked/i)).toBeDefined();
    });

    // Company affiliation reflected
    expect(screen.getAllByText(/Google/i).length).toBeGreaterThan(0);
  });

  it('Public visitors can access the transparency ledger without signing in', async () => {
    render(<App />);

    // Navigate to Scam reports via nav (exact name)
    const scamReportsNav = screen.getByRole('button', { name: /^Scam reports$/i });
    fireEvent.click(scamReportsNav);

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

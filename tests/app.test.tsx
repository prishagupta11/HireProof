import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';

describe('OfferTrust Integration Test (React Testing Library)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches to Candidate portal, loads lookalike demo, runs verification, and renders High Risk badge with lookalike finding', async () => {
    render(<App />);

    // 1. Assert header title renders
    expect(screen.getByRole('heading', { level: 1, name: /OfferTrust/i })).toBeDefined();

    // 2. Select Candidate Portal tab
    const candidateTab = screen.getByRole('tab', { name: /Candidate Portal/i });
    fireEvent.click(candidateTab);

    // 3. Load lookalike domain demo button (Scenario 4)
    const lookalikeBtn = await screen.findByRole('button', {
      name: /4\. Lookalike Domain/i,
    });
    fireEvent.click(lookalikeBtn);

    // 4. Assert recruiter email input received the lookalike domain (await async hash/extraction)
    const emailInput = screen.getByLabelText(/Recruiter Email/i) as HTMLInputElement;
    await waitFor(() => {
      expect(emailInput.value).toBe('hr@g00gle-hr.com');
    });

    // 5. Wait for button to be enabled and click "Run Smart Verification Engine" button
    const verifyBtn = screen.getByRole('button', {
      name: /Run Smart Verification Engine/i,
    });
    await waitFor(() => {
      expect((verifyBtn as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(verifyBtn);

    // 6. Assert findings list mentions the lookalike domain
    await waitFor(() => {
      const findingElement = screen.getByText(/Suspicious lookalike domain detected/i);
      expect(findingElement).toBeDefined();
      expect(findingElement.textContent).toContain('@g00gle-hr.com');
    });

    // 7. Assert High Risk verdict badge is rendered
    await waitFor(() => {
      const highRiskElements = screen.getAllByText(/High Risk/i);
      expect(highRiskElements.length).toBeGreaterThan(0);
    });

    // 8. Assert Offer ID and SHA-256 with copy buttons exist in the banner
    expect(screen.getByText(/Offer ID:/i)).toBeDefined();
    expect(screen.getByText(/SHA-256 Fingerprint:/i)).toBeDefined();
  });

  it('HR Verifier masks candidate name when consent.maskName is true', async () => {
    render(<App />);

    // Switch to HR / Company Verifier tab
    const hrTab = screen.getByRole('tab', { name: /HR \/ Company Verifier/i });
    fireEvent.click(hrTab);

    // Initial selected offer has consent.maskName: true (from INITIAL_OFFERS[0])
    await waitFor(() => {
      expect(screen.getByText(/Candidate \(hidden\)/i)).toBeDefined();
      expect(screen.getByText(/Masked per candidate consent/i)).toBeDefined();
    });

    // Search input placeholder explains both Offer ID and Hash are accepted
    const searchInput = screen.getByPlaceholderText(/Search by Offer ID.*both accepted/i);
    expect(searchInput).toBeDefined();
  });

  it('Public benchmarks exclude offers without benchmarkOnly: true and non-Likely Genuine offers', async () => {
    render(<App />);

    // Switch to Public Transparency Ledger
    const auditorTab = screen.getByRole('tab', { name: /Public Transparency Ledger/i });
    fireEvent.click(auditorTab);

    // Sub-tab benchmarks is active by default
    await waitFor(() => {
      expect(screen.getByText(/Reference dataset \(illustrative\)/i)).toBeDefined();
      expect(screen.getByText(/Live consent-verified/i)).toBeDefined();
    });

    // In initial seed, only genuine offers with benchmarkOnly: true are counted in live column
    // (offer-google-seed-01 and offer-infosys-seed-02 are Software Engineers with benchmarkOnly: true)
    await waitFor(() => {
      const liveElements = screen.getAllByText(/2 live offers/i);
      expect(liveElements.length).toBeGreaterThan(0);
    });
  });
});

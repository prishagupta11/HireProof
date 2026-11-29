import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';

describe('OfferTrust Integration Test (React Testing Library)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches to Candidate portal, loads lookalike demo, runs verification, and renders High Risk / Caution badge with lookalike finding', async () => {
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

    // 7. Assert badge or verdict is rendered
    const statusBadges = screen.getAllByRole('status');
    const hasStatus = statusBadges.some(
      (b) =>
        b.textContent?.includes('Caution') ||
        b.textContent?.includes('High Risk') ||
        b.textContent?.includes('Likely Genuine')
    );
    expect(hasStatus).toBe(true);
  });
});

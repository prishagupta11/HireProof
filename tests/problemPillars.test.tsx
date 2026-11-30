/**
 * @file tests/problemPillars.test.ts
 * Regression & problem-pillar tests for HireProof:
 *  1. Edited-field exploit prevention (FIELD_EDITED warn -15, lookalike stays High Risk, UI notice)
 *  2. Zero rawText storage in OfferItem & localStorage after check
 *  3. Landing page Example result matches real engine output + grouped scam rows + honest FAQ
 *  4. Consent filtering & candidateName resolution + evidence-backed blacklist validation
 *  5. Sample HR signature labeling ("Sample signature (not company-verified)")
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../src/App';
import { TrustBadge } from '../src/components/TrustBadge';
import { runVerification, getLeadingVerdictSentence } from '../src/core/detection';
import { filterOfferForSharing } from '../src/core/consent';
import { resolveCandidateName, extractMetadata } from '../src/core/extractMetadata';
import { submitFraudReport } from '../src/core/blacklist';
import {
  INITIAL_OFFERS,
  OFFICIAL_DOMAINS,
  SEED_BLACKLIST_ENTRIES,
  SEED_FRAUD_REPORTS,
  DEMO_RAW_TEXTS,
} from '../src/data/seed';
import type { VerificationContext, ConsentSettings } from '../src/types';

describe('OfferTrust Core Pillars & Security Regressions', () => {
  const baseContext: VerificationContext = {
    existingOffers: INITIAL_OFFERS,
    officialDomains: OFFICIAL_DOMAINS,
    blacklistEntries: SEED_BLACKLIST_ENTRIES,
    fraudReports: SEED_FRAUD_REPORTS,
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(null, '', '/');
    }
  });

  it('regression: lookalike sample with sender edited to recruitment@google.com is still High Risk and emits FIELD_EDITED (-15)', () => {
    const sampleText = DEMO_RAW_TEXTS.lookalikeGoogle;
    const editedMetadata = {
      ...extractMetadata(sampleText),
      recruiterEmail: 'recruitment@google.com', // Attempted bypass!
    };

    const result = runVerification(
      {
        rawText: sampleText,
        offerHash: 'unique-edited-field-test-hash',
        metadata: editedMetadata,
      },
      baseContext
    );

    expect(result.verdict).toBe('High Risk');
    expect(result.trustScore).toBeLessThan(40);
    const editedFinding = result.findings.find((f) => f.ruleId === 'FIELD_EDITED');
    expect(editedFinding).toBeDefined();
    expect(editedFinding?.severity).toBe('warn');
    expect(editedFinding?.pointsDeducted).toBe(15);
    expect(editedFinding?.message).toContain('hr@g00gle-hr.com');
    expect(editedFinding?.message).toContain('recruitment@google.com');
    expect(result.findings.some((f) => f.ruleId === 'DOMAIN_LOOKALIKE')).toBe(true);
  });

  it('regression: UI shows plain notice when sender email is edited and never stores rawText in localStorage', async () => {
    render(<App />);

    // Navigate to Check screen
    fireEvent.click(screen.getByRole('button', { name: /Check my offer letter/i }));

    // Paste lookalike offer letter
    const textarea = screen.getByPlaceholderText(/Paste the complete text of your offer letter here\.\.\./i);
    fireEvent.change(textarea, { target: { value: DEMO_RAW_TEXTS.lookalikeGoogle } });

    // Edit sender email to legitimate Google email
    const emailInput = await screen.findByLabelText(/Sender email/i);
    fireEvent.change(emailInput, { target: { value: 'recruitment@google.com' } });

    // Submit check
    fireEvent.click(screen.getByRole('button', { name: /Check this offer/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/You changed the sender email\. We still checked the one in the letter\./i)
      ).toBeDefined();
    });

    // Assert localStorage never contains rawText or the letter text
    const storedOffersRaw = localStorage.getItem('hireproof_offers') || '[]';
    expect(storedOffersRaw).not.toContain('"rawText"');
    expect(storedOffersRaw).not.toContain('Congratulations! We are thrilled to offer you');
  });

  it('regression: landing page Example result matches real engine output for g00gle-hr.com and FAQ is honest', () => {
    const sampleText = DEMO_RAW_TEXTS.lookalikeGoogle;
    const expected = runVerification(
      {
        rawText: sampleText,
        offerHash: 'landing-example-preview-hash',
        metadata: extractMetadata(sampleText),
      },
      {
        existingOffers: [],
        officialDomains: OFFICIAL_DOMAINS,
        blacklistEntries: [],
        fraudReports: [],
      }
    );

    render(<App />);

    expect(screen.getByText(`Score: ${expected.trustScore} / 100`)).toBeDefined();
    expect(screen.getByText(/Does HireProof read my letter\?/i)).toBeDefined();
    expect(screen.queryByText(/How can you check an offer without reading it\?/i)).toBeNull();
  });

  it('rejects exact duplicate offer hashes with EXACT_DUPLICATE_HASH reason code', () => {
    const existing = INITIAL_OFFERS[0];
    const result = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: existing.offerHash,
        metadata: existing.metadata,
        offerId: 'new-submission-id',
      },
      baseContext
    );

    expect(result.verdict).toBe('Duplicate');
    expect(result.trustScore).toBeLessThanOrEqual(10);
    expect(result.findings.some((f) => f.ruleId === 'EXACT_DUPLICATE_HASH')).toBe(true);
    expect(getLeadingVerdictSentence(result, existing.metadata)).toContain('exact duplicate');
  });

  it('enforces consent field masking and candidateName priority (parsed -> displayName -> Candidate)', () => {
    const offer = INITIAL_OFFERS[0];

    expect(resolveCandidateName('Ananya Roy', 'Logged User')).toBe('Ananya Roy');
    expect(resolveCandidateName('Candidate', 'Logged User')).toBe('Logged User');
    expect(resolveCandidateName(null, 'Logged User')).toBe('Logged User');
    expect(resolveCandidateName('Candidate', null)).toBe('Candidate');

    const maskedConsent: ConsentSettings = {
      maskName: true,
      maskJoiningDate: true,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    };
    const maskedView = filterOfferForSharing(offer, maskedConsent, 'Logged User');
    expect(maskedView.candidateName).toBe('Candidate (hidden)');
    expect(maskedView.joiningDate).toBeNull();

    const benchmarkView = filterOfferForSharing(
      offer,
      { ...maskedConsent, maskName: false, benchmarkOnly: true },
      'Logged User'
    );
    expect(benchmarkView.company).toBeNull();
    expect(benchmarkView.candidateName).toBeNull();
    expect(benchmarkView.isBenchmarkOnly).toBe(true);
  });

  it('enforces SHA-256 evidence validation before adding to Community Fraud Blacklist', () => {
    const state = {
      entries: [...SEED_BLACKLIST_ENTRIES],
      reports: [...SEED_FRAUD_REPORTS],
    };

    const invalidRes = submitFraudReport(
      {
        target: 'scammer@fake-jobs.com',
        targetType: 'email',
        reason: 'Demanded upfront laptop security deposit.',
        evidenceHash: 'not-a-valid-sha256-hash',
        reporterId: 'user-1',
        reporterRole: 'candidate',
      },
      state
    );
    expect(invalidRes.success).toBe(false);

    const validRes = submitFraudReport(
      {
        target: 'scammer@fake-jobs.com',
        targetType: 'email',
        reason: 'Demanded upfront laptop security deposit.',
        evidenceHash: 'b'.repeat(64),
        reporterId: 'user-1',
        reporterRole: 'candidate',
      },
      state
    );
    expect(validRes.success).toBe(true);
    expect(validRes.updatedState.entries.some((e) => e.target === 'scammer@fake-jobs.com')).toBe(true);
  });

  it('labels sample HR signatures as "Sample signature (not company-verified)" and excludes them from "Confirmed by the company"', () => {
    const { rerender } = render(<TrustBadge status="Sample Signed" size="small" />);
    expect(screen.getByText(/Sample signature \(not company-verified\)/i)).toBeDefined();
    expect(screen.queryByText(/Confirmed by the company/i)).toBeNull();

    rerender(<TrustBadge status="Signed" size="small" />);
    expect(screen.getByText(/Confirmed by the company/i)).toBeDefined();
  });
});

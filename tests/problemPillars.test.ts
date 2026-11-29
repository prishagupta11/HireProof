/**
 * @file tests/problemPillars.test.ts
 * Unit tests for refactored OfferTrust problem-pillar modules:
 *  - src/utils/offerVerifier.ts (duplicate hash rejection & structured reason codes)
 *  - src/utils/consentFilter.ts (consent field masking & candidateName resolution)
 *  - src/utils/fraudBlacklist.ts (evidence-backed SHA-256 blacklist validation)
 */

import { describe, it, expect } from 'vitest';
import {
  verifyOfferWithReasons,
  OFFER_REASON_CODES,
  getLeadingVerdictSentence,
} from '../src/utils/offerVerifier';
import { filterOfferForSharing, resolveCandidateName } from '../src/utils/consentFilter';
import {
  validateEvidenceAndSubmitReport,
  getEvidenceBackedBlacklistEntries,
} from '../src/utils/fraudBlacklist';
import {
  INITIAL_OFFERS,
  OFFICIAL_DOMAINS,
  SEED_BLACKLIST_ENTRIES,
  SEED_FRAUD_REPORTS,
} from '../src/data/seed';
import type { VerificationContext, ConsentSettings } from '../src/types';

describe('OfferTrust Core Problem Pillars (Refactored Utils)', () => {
  const baseContext: VerificationContext = {
    existingOffers: INITIAL_OFFERS,
    officialDomains: OFFICIAL_DOMAINS,
    blacklistEntries: SEED_BLACKLIST_ENTRIES,
    fraudReports: SEED_FRAUD_REPORTS,
  };

  it('rejects exact duplicate offer hashes with EXACT_DUPLICATE_HASH reason code', () => {
    const existing = INITIAL_OFFERS[0];
    const report = verifyOfferWithReasons(
      {
        rawText: existing.rawText,
        offerHash: existing.offerHash,
        metadata: existing.metadata,
        offerId: 'new-submission-id',
      },
      baseContext
    );

    expect(report.isDuplicate).toBe(true);
    expect(report.reasonCodes).toContain(OFFER_REASON_CODES.EXACT_DUPLICATE_HASH);
    expect(report.result.verdict).toBe('Duplicate');
    expect(report.result.trustScore).toBeLessThanOrEqual(10);
    expect(getLeadingVerdictSentence(report.result, existing.metadata)).toContain('exact duplicate');
  });

  it('emits structured domain and compensation reason codes for fake offers', () => {
    const metadata = {
      company: 'Google',
      role: 'Software Engineer',
      baseCtcLpa: 95,
      bonusLpa: null,
      recruiterEmail: 'hr@g00gle-hr.com',
      issueDate: '2026-01-10',
      joiningDate: '2026-02-01',
      confidence: {},
    };

    const report = verifyOfferWithReasons(
      {
        rawText: 'Offer letter from Google with CTC 95 LPA.',
        offerHash: 'a'.repeat(64),
        metadata,
        offerId: 'fake-offer-test',
      },
      baseContext
    );

    expect(report.hasDomainAnomaly).toBe(true);
    expect(report.hasCompensationAnomaly).toBe(true);
    expect(report.reasonCodes).toContain(OFFER_REASON_CODES.DOMAIN_LOOKALIKE);
    expect(report.reasonCodes).toContain(OFFER_REASON_CODES.COMPENSATION_OUTLIER_HIGH);
    expect(report.result.verdict).toBe('High Risk');
  });

  it('enforces consent field masking and candidateName priority (parsed -> displayName -> Candidate)', () => {
    const offer = INITIAL_OFFERS[0];

    // 1. Parsed name takes precedence when unmasked
    expect(resolveCandidateName('Ananya Roy', 'Logged User')).toBe('Ananya Roy');
    // 2. Falls back to displayName when parsed name is "Candidate" or empty
    expect(resolveCandidateName('Candidate', 'Logged User')).toBe('Logged User');
    expect(resolveCandidateName(null, 'Logged User')).toBe('Logged User');
    // 3. Falls back to "Candidate" when neither is present
    expect(resolveCandidateName('Candidate', null)).toBe('Candidate');

    // 4. Masking hides candidate name even when userDisplayName is provided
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

    // 5. Benchmark-only strips company and candidateName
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

    // Reject missing/invalid evidence hash
    const invalidRes = validateEvidenceAndSubmitReport(
      {
        target: 'scammer@fake-jobs.com',
        targetType: 'email',
        reason: 'Demanded upfront laptop security deposit.',
        evidenceHash: 'not-a-valid-sha256-hash',
        reporterRole: 'candidate',
      },
      state
    );
    expect(invalidRes.success).toBe(false);
    expect(invalidRes.error).toContain('Invalid evidence hash');

    // Accept valid 64-char hex SHA-256 hash
    const validHash = 'b'.repeat(64);
    const validRes = validateEvidenceAndSubmitReport(
      {
        target: 'scammer@fake-jobs.com',
        targetType: 'email',
        reason: 'Demanded upfront laptop security deposit.',
        evidenceHash: validHash,
        reporterRole: 'candidate',
      },
      state
    );
    expect(validRes.success).toBe(true);
    const backed = getEvidenceBackedBlacklistEntries(validRes.updatedState.entries);
    expect(backed.some((e) => e.target === 'scammer@fake-jobs.com')).toBe(true);
  });
});

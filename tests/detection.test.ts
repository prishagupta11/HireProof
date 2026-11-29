import { describe, it, expect } from 'vitest';
import {
  checkExactDuplicate,
  runVerification,
  INITIAL_SCORE,
  SCORE_DUPLICATE_CAP,
  PENALTY_FREE_MAIL,
  PENALTY_LOOKALIKE_DOMAIN,
  PENALTY_COMPENSATION_OUTLIER,
  PENALTY_BLACKLIST_VERIFIED_FRAUD,
  PENALTY_BLACKLIST_UNDER_REVIEW,
} from '../src/core/detection';
import { sha256Hex, normalizeOfferText } from '../src/core/hash';
import { extractMetadata } from '../src/core/extractMetadata';
import type { VerificationContext, OfferItem } from '../src/types';
import {
  OFFICIAL_DOMAINS,
  DEMO_RAW_TEXTS,
  INITIAL_OFFERS,
  SEED_BLACKLIST_ENTRIES,
  SEED_FRAUD_REPORTS,
  DEMO_SCENARIOS,
} from '../src/data/seed';

const emptyContext: VerificationContext = {
  existingOffers: [],
  officialDomains: OFFICIAL_DOMAINS,
  blacklistEntries: [],
  fraudReports: [],
};

describe('Verification & Fraud Detection Engine', () => {
  it('detects exact duplicate offer hashes and caps score at 10', async () => {
    const hash = 'd47f0ad821b6c99b5f888765d4ed6d47c1633fb11f23a932af92c0c834c03865';
    const isDup = checkExactDuplicate(hash, [{ offerHash: hash, id: 'offer-1' }]);
    expect(isDup).toBe(true);

    const contextWithDup: VerificationContext = {
      ...emptyContext,
      existingOffers: [
        {
          id: 'offer-1',
          candidateName: 'Existing Candidate',
          rawText: DEMO_RAW_TEXTS.genuineGoogle,
          offerHash: hash,
          fileType: 'text',
          metadata: {
            company: 'Google',
            role: 'Software Engineer',
            baseCtcLpa: 24,
            bonusLpa: 4,
            recruiterEmail: 'recruitment@google.com',
            issueDate: '15/03/2026',
            joiningDate: '01/05/2026',
            confidence: {},
          },
          consent: {
            maskName: false,
            maskJoiningDate: false,
            benchmarkOnly: false,
            expiringLink: false,
            linkTtlHours: 48,
          },
          verificationResult: { trustScore: 100, verdict: 'Likely Genuine', findings: [] },
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: hash,
        metadata: {
          company: 'Google',
          role: 'Software Engineer',
          baseCtcLpa: 24,
          bonusLpa: 4,
          recruiterEmail: 'recruitment@google.com',
          issueDate: '15/03/2026',
          joiningDate: '01/05/2026',
          confidence: {},
        },
      },
      contextWithDup
    );

    expect(res.verdict).toBe('Duplicate');
    expect(res.trustScore).toBe(SCORE_DUPLICATE_CAP);
    expect(res.findings.some((f) => f.ruleId === 'EXACT_DUPLICATE_HASH')).toBe(true);
  });

  it('detects duplicate even with cosmetic whitespace differences after normalization', async () => {
    const originalText = DEMO_RAW_TEXTS.genuineGoogle;
    const reorderedWhitespaceText = `  ${DEMO_RAW_TEXTS.genuineGoogle.replace(/\n/g, '\r\n   ')}   \n\n\n\n`;

    const hash1 = await sha256Hex(normalizeOfferText(originalText));
    const hash2 = await sha256Hex(normalizeOfferText(reorderedWhitespaceText));

    expect(hash1).toBe(hash2);

    const isDup = checkExactDuplicate(hash2, [{ offerHash: hash1, id: 'prev-offer' }]);
    expect(isDup).toBe(true);
  });

  it('scores clean genuine offer >= 75 (Likely Genuine)', () => {
    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: 'random-unique-hash-001',
        metadata: {
          company: 'Google',
          role: 'Software Engineer',
          baseCtcLpa: 24,
          bonusLpa: 4,
          recruiterEmail: 'recruitment@google.com',
          issueDate: '15/03/2026',
          joiningDate: '01/05/2026',
          confidence: {},
        },
      },
      emptyContext
    );

    expect(res.trustScore).toBeGreaterThanOrEqual(75);
    expect(res.verdict).toBe('Likely Genuine');
  });

  it('flags free-mail recruiter domain with 35 point deduction', () => {
    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.freemailAmazon,
        offerHash: 'random-unique-hash-002',
        metadata: {
          company: 'Amazon',
          role: 'Backend Developer',
          baseCtcLpa: 16,
          bonusLpa: null,
          recruiterEmail: 'amazon.hiring.team@gmail.com',
          issueDate: '20/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      emptyContext
    );

    const freeMailFinding = res.findings.find((f) => f.ruleId === 'DOMAIN_FREE_MAIL');
    expect(freeMailFinding).toBeDefined();
    expect(freeMailFinding?.pointsDeducted).toBe(PENALTY_FREE_MAIL);
    expect(res.trustScore).toBe(INITIAL_SCORE - PENALTY_FREE_MAIL);
    expect(res.verdict).toBe('Caution');
  });

  it('flags g00gle-hr.com as lookalike for google.com with 45 point deduction', () => {
    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.lookalikeGoogle,
        offerHash: 'random-unique-hash-003',
        metadata: {
          company: 'Google',
          role: 'Software Engineer',
          baseCtcLpa: 22,
          bonusLpa: null,
          recruiterEmail: 'hr@g00gle-hr.com',
          issueDate: '18/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      emptyContext
    );

    const lookalikeFinding = res.findings.find((f) => f.ruleId === 'DOMAIN_LOOKALIKE');
    expect(lookalikeFinding).toBeDefined();
    expect(lookalikeFinding?.pointsDeducted).toBe(PENALTY_LOOKALIKE_DOMAIN);
  });

  it('flags unrealistic compensation outlier (>2.5x median) with 20 point deduction', () => {
    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.outlierMicrosoft,
        offerHash: 'random-unique-hash-004',
        metadata: {
          company: 'Microsoft',
          role: 'Software Engineer',
          baseCtcLpa: 95, // Median for SWE is 16 LPA; 95 > 16 * 2.5 = 40
          bonusLpa: 20,
          recruiterEmail: 'hr@microsoft.com',
          issueDate: '12/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      emptyContext
    );

    const outlierFinding = res.findings.find((f) => f.ruleId === 'COMPENSATION_OUTLIER_HIGH');
    expect(outlierFinding).toBeDefined();
    expect(outlierFinding?.pointsDeducted).toBe(PENALTY_COMPENSATION_OUTLIER);
  });

  it('deducts points for missing required statutory clauses', () => {
    const bareText = 'We offer you the job of Software Engineer at Google. Please join tomorrow.';
    const res = runVerification(
      {
        rawText: bareText,
        offerHash: 'random-unique-hash-005',
        metadata: {
          company: 'Google',
          role: 'Software Engineer',
          baseCtcLpa: 20,
          bonusLpa: null,
          recruiterEmail: 'recruitment@google.com',
          issueDate: '15/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      emptyContext
    );

    const clauseFinding = res.findings.find((f) => f.ruleId === 'MISSING_CONTRACT_CLAUSES');
    expect(clauseFinding).toBeDefined();
    expect(clauseFinding?.pointsDeducted).toBeGreaterThan(0);
  });

  it('drops score when recruiter or company is blacklisted', () => {
    const contextWithBlacklist: VerificationContext = {
      ...emptyContext,
      blacklistEntries: [
        {
          target: 'scam@phishing-recruiters.com',
          targetType: 'email',
          status: 'Verified Fraud',
          reportCount: 4,
          evidenceHashes: ['a'.repeat(64)],
          reports: [],
          ecosystemRisk: 90,
          lastUpdated: new Date().toISOString(),
        },
        {
          target: 'suspicious@startup-hr.com',
          targetType: 'email',
          status: 'Under Review',
          reportCount: 1,
          evidenceHashes: ['b'.repeat(64)],
          reports: [],
          ecosystemRisk: 40,
          lastUpdated: new Date().toISOString(),
        },
      ],
    };

    const resFraud = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: 'random-unique-hash-006',
        metadata: {
          company: 'Google',
          role: 'Software Engineer',
          baseCtcLpa: 24,
          bonusLpa: 4,
          recruiterEmail: 'scam@phishing-recruiters.com',
          issueDate: '15/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      contextWithBlacklist
    );

    expect(resFraud.findings.some((f) => f.pointsDeducted === PENALTY_BLACKLIST_VERIFIED_FRAUD)).toBe(true);

    const resReview = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: 'random-unique-hash-007',
        metadata: {
          company: 'Google',
          role: 'Software Engineer',
          baseCtcLpa: 24,
          bonusLpa: 4,
          recruiterEmail: 'suspicious@startup-hr.com',
          issueDate: '15/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      contextWithBlacklist
    );

    expect(resReview.findings.some((f) => f.pointsDeducted === PENALTY_BLACKLIST_UNDER_REVIEW)).toBe(true);
  });

  it('clamps trust score between 0 and 100', () => {
    const res = runVerification(
      {
        rawText: 'Bare scam string',
        offerHash: 'random-unique-hash-008',
        metadata: {
          company: 'FakeCorp',
          role: 'Software Engineer',
          baseCtcLpa: 200,
          bonusLpa: null,
          recruiterEmail: 'scam@phishing-recruiters.com',
          issueDate: null,
          joiningDate: null,
          confidence: {},
        },
      },
      {
        ...emptyContext,
        blacklistEntries: [
          {
            target: 'scam@phishing-recruiters.com',
            targetType: 'email',
            status: 'Verified Fraud',
            reportCount: 5,
            evidenceHashes: ['a'.repeat(64)],
            reports: [],
            ecosystemRisk: 100,
            lastUpdated: new Date().toISOString(),
          },
        ],
      }
    );

    expect(res.trustScore).toBeGreaterThanOrEqual(0);
    expect(res.trustScore).toBeLessThanOrEqual(100);
  });

  it('guarantees findings point deductions explainably sum to final trust score', () => {
    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.freemailAmazon,
        offerHash: 'random-unique-hash-009',
        metadata: {
          company: 'Amazon',
          role: 'Backend Developer',
          baseCtcLpa: 16,
          bonusLpa: null,
          recruiterEmail: 'amazon.hiring.team@gmail.com',
          issueDate: '20/03/2026',
          joiningDate: null,
          confidence: {},
        },
      },
      emptyContext
    );

    const totalDeducted = res.findings.reduce((sum, f) => sum + f.pointsDeducted, 0);
    expect(res.trustScore).toBe(INITIAL_SCORE - totalDeducted);
  });

  it('regression: verifying the same draftId twice does not match itself as a duplicate', async () => {
    const rawText = DEMO_RAW_TEXTS.genuineGoogle;
    const hash = await sha256Hex(normalizeOfferText(rawText));
    const draftId = 'draft-candidate-session-123';

    // Simulated existing offer with this draftId already in the store
    const existingDraft: OfferItem = {
      id: draftId,
      candidateName: 'Test Candidate',
      rawText,
      offerHash: hash,
      fileType: 'text',
      metadata: extractMetadata(rawText),
      consent: {
        maskName: false,
        maskJoiningDate: false,
        benchmarkOnly: false,
        expiringLink: false,
        linkTtlHours: 48,
      },
      verificationResult: { trustScore: 100, verdict: 'Likely Genuine', findings: [] },
      createdAt: new Date().toISOString(),
    };

    const contextWithSameDraft: VerificationContext = {
      ...emptyContext,
      existingOffers: [existingDraft],
    };

    // When re-verifying passing the same draftId as offerId:
    const res = runVerification(
      {
        rawText,
        offerHash: hash,
        metadata: extractMetadata(rawText),
        offerId: draftId,
      },
      contextWithSameDraft
    );

    // Should NOT be marked as duplicate
    expect(res.verdict).toBe('Likely Genuine');
    expect(res.trustScore).toBe(100);
    expect(res.findings.some((f) => f.ruleId === 'EXACT_DUPLICATE_HASH')).toBe(false);
  });

  it('regression: scenarios 1-6 produce exact expected verdicts and deductions sum to 100 - score', async () => {
    const seedContext: VerificationContext = {
      existingOffers: INITIAL_OFFERS,
      officialDomains: OFFICIAL_DOMAINS,
      blacklistEntries: SEED_BLACKLIST_ENTRIES,
      fraudReports: SEED_FRAUD_REPORTS,
    };

    const expectedVerdicts: Record<string, string> = {
      'demo-genuine-google': 'Likely Genuine',
      'demo-genuine-infosys': 'Likely Genuine',
      'demo-freemail-amazon': 'Caution',
      'demo-lookalike-google': 'High Risk',
      'demo-outlier-microsoft': 'Caution',
      'demo-duplicate-google': 'Duplicate',
    };

    for (const scenario of DEMO_SCENARIOS) {
      const hash = await sha256Hex(normalizeOfferText(scenario.rawText));
      const meta = extractMetadata(scenario.rawText);

      const res = runVerification(
        {
          rawText: scenario.rawText,
          offerHash: hash,
          metadata: meta,
        },
        seedContext
      );

      // Verify verdict
      const expected = expectedVerdicts[scenario.id];
      expect(
        res.verdict,
        `Scenario ${scenario.label} expected verdict ${expected} but got ${res.verdict}`
      ).toBe(expected);

      // Verify deduction sum invariant
      const sumDeductions = res.findings.reduce((acc, f) => acc + f.pointsDeducted, 0);
      expect(
        100 - sumDeductions,
        `Scenario ${scenario.label}: 100 - deductions (${sumDeductions}) must equal trustScore (${res.trustScore})`
      ).toBe(res.trustScore);
    }
  });
});

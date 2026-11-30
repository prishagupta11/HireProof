import { describe, it, expect } from 'vitest';
import {
  submitFraudReport,
  isValidEvidenceHash,
  isBlacklisted,
  confirmFraudListing,
  disputeBlacklistListing,
  addPublicReply,
  maskPublicEmail,
  type BlacklistState,
} from '../src/core/blacklist';

describe('Blacklist & Fraud Intelligence Ledger', () => {
  const sampleHash1 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const sampleHash2 = 'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1';
  const sampleHash3 = 'c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2';
  const sampleHash4 = 'd4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3';

  const matureDate = '2025-01-01T00:00:00.000Z';
  const nowMs = new Date('2026-11-30T05:00:00.000Z').getTime();

  const initialState: BlacklistState = {
    entries: [],
    reports: [],
  };

  it('validates 64-character hexadecimal SHA-256 evidence hashes and rejects invalid or placeholder hashes', () => {
    expect(isValidEvidenceHash(sampleHash1)).toBe(true);
    expect(isValidEvidenceHash('not-a-hash')).toBe(false);
    expect(isValidEvidenceHash('a1b2c3')).toBe(false);
    expect(isValidEvidenceHash(sampleHash1 + '1234')).toBe(false);
    expect(isValidEvidenceHash('z'.repeat(64))).toBe(false);
    expect(isValidEvidenceHash('0'.repeat(64))).toBe(false);
  });

  it('requires a signed-in account and rejects invalid/placeholder evidence hashes', () => {
    const unauth = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        reason: 'Demanded advance fees for laptop.',
        evidenceHash: sampleHash1,
        reporterId: '',
        reporterRole: 'candidate',
      },
      initialState
    );
    expect(unauth.success).toBe(false);

    const invalidHash = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        reason: 'Demanded advance fees for laptop.',
        evidenceHash: '0'.repeat(64),
        reporterId: 'user-1',
        reporterRole: 'candidate',
      },
      initialState
    );
    expect(invalidHash.success).toBe(false);
    expect(invalidHash.error).toContain('Invalid evidence hash');
  });

  it('prevents one account from creating multiple reports against one target and enforces 3/hour rate limit', () => {
    const s1 = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        category: 'Advance fee / deposit',
        reason: 'Demanded Rs 5000 security deposit.',
        incidentDate: '2026-11-28',
        evidenceHash: sampleHash1,
        reporterId: 'user-1',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: matureDate,
        now: nowMs,
      },
      initialState
    );
    expect(s1.success).toBe(true);

    // Same account, same target, different hash -> blocked
    const s2 = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        reason: 'Second attempt against same target.',
        evidenceHash: sampleHash2,
        reporterId: 'user-1',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: matureDate,
        now: nowMs + 1000,
      },
      s1.updatedState
    );
    expect(s2.success).toBe(false);
    expect(s2.error).toContain('one report per account per target');

    // Same account reporting 3 different targets within 1 hour -> 4th is rate-limited
    const t2 = submitFraudReport(
      {
        target: 'fraud2@fakeagency.com',
        targetType: 'email',
        reason: 'Advance fee scam report two.',
        evidenceHash: sampleHash2,
        reporterId: 'user-1',
        reporterRole: 'candidate',
        now: nowMs + 2000,
      },
      s1.updatedState
    );
    const t3 = submitFraudReport(
      {
        target: 'fraud3@fakeagency.com',
        targetType: 'email',
        reason: 'Advance fee scam report three.',
        evidenceHash: sampleHash3,
        reporterId: 'user-1',
        reporterRole: 'candidate',
        now: nowMs + 3000,
      },
      t2.updatedState
    );
    expect(t3.success).toBe(true);

    const t4 = submitFraudReport(
      {
        target: 'fraud4@fakeagency.com',
        targetType: 'email',
        reason: 'Advance fee scam report four.',
        evidenceHash: sampleHash4,
        reporterId: 'user-1',
        reporterRole: 'candidate',
        now: nowMs + 4000,
      },
      t3.updatedState
    );
    expect(t4.success).toBe(false);
    expect(t4.error).toContain('Maximum 3 reports per hour');
  });

  it('requires >= 2 independent accounts (half weight < 24h) plus moderator or company HR denial to confirm fraud', () => {
    // Report 1 from young account (< 24h old -> 0.5 weight)
    const r1 = submitFraudReport(
      {
        target: 'scammer@quickjobs.org',
        targetType: 'email',
        reason: 'Requested registration fee via UPI.',
        evidenceHash: sampleHash1,
        reporterId: 'young-user-1',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: new Date(nowMs - 3600 * 1000).toISOString(),
        now: nowMs,
      },
      initialState
    );
    expect(r1.updatedState.entries[0].status).toBe('Reported');

    // Confirming with only 1 account fails
    const failConfirm1 = confirmFraudListing(
      'scammer@quickjobs.org',
      'mod-1',
      { isModerator: true, now: nowMs },
      r1.updatedState
    );
    expect(failConfirm1.success).toBe(false);

    // Report 2 from another young account (< 24h -> total weight 1.0 < 2.0) -> still cannot confirm
    const r2 = submitFraudReport(
      {
        target: 'scammer@quickjobs.org',
        targetType: 'email',
        reason: 'Requested training fee via UPI.',
        evidenceHash: sampleHash2,
        reporterId: 'young-user-2',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: new Date(nowMs - 3600 * 1000).toISOString(),
        now: nowMs + 1000,
      },
      r1.updatedState
    );
    expect(r2.updatedState.entries[0].status).toBe('Under review');

    const failConfirmYoung = confirmFraudListing(
      'scammer@quickjobs.org',
      'mod-1',
      { isModerator: true, now: nowMs + 2000 },
      r2.updatedState
    );
    expect(failConfirmYoung.success).toBe(false);

    // Report 3 from mature account (> 24h -> weight 1.0, total weight = 2.0)
    const r3 = submitFraudReport(
      {
        target: 'scammer@quickjobs.org',
        targetType: 'email',
        reason: 'Fake offer letter requesting deposit.',
        evidenceHash: sampleHash3,
        reporterId: 'mature-user-3',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: matureDate,
        now: nowMs + 3000,
      },
      r2.updatedState
    );

    // Company HR without denial statement fails
    const failNoDenial = confirmFraudListing(
      'scammer@quickjobs.org',
      'hr-1',
      { isVerifiedCompanyHr: true, denialStatement: 'Looks suspicious.', now: nowMs + 4000 },
      r3.updatedState
    );
    expect(failNoDenial.success).toBe(false);

    // Verified HR stating "We did not issue this" succeeds!
    const confirmed = confirmFraudListing(
      'scammer@quickjobs.org',
      'hr-google',
      {
        isVerifiedCompanyHr: true,
        denialStatement: 'We did not issue this offer letter.',
        now: nowMs + 5000,
      },
      r3.updatedState
    );
    expect(confirmed.success).toBe(true);
    expect(confirmed.updatedState.entries[0].status).toBe('Confirmed fraud');
    expect(confirmed.updatedState.entries[0].statusHistory?.length).toBeGreaterThanOrEqual(3);
  });

  it('supports due process: public reply and dispute reopening to Under review', () => {
    const r1 = submitFraudReport(
      {
        target: 'hr@acme-recruiting.com',
        targetType: 'email',
        reason: 'Suspicious domain reported by candidate.',
        evidenceHash: sampleHash1,
        reporterId: 'user-1',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: matureDate,
        now: nowMs,
      },
      initialState
    );
    const r2 = submitFraudReport(
      {
        target: 'hr@acme-recruiting.com',
        targetType: 'email',
        reason: 'Second candidate report for domain.',
        evidenceHash: sampleHash2,
        reporterId: 'user-2',
        reporterRole: 'candidate',
        reporterAccountCreatedAt: matureDate,
        now: nowMs + 1000,
      },
      r1.updatedState
    );
    const confirmed = confirmFraudListing(
      'hr@acme-recruiting.com',
      'mod-1',
      { isModerator: true, now: nowMs + 2000 },
      r2.updatedState
    ).updatedState;

    const withReply = addPublicReply(
      'hr@acme-recruiting.com',
      { author: 'Acme HR', role: 'acme-recruiting.com', message: 'We are investigating this mailbox.' },
      confirmed,
      nowMs + 3000
    );
    expect(withReply.entries[0].publicReplies?.length).toBe(1);

    const disputed = disputeBlacklistListing(
      'hr@acme-recruiting.com',
      'Acme Legal',
      'Mailbox was compromised and has been rotated.',
      withReply,
      nowMs + 4000
    );
    expect(disputed.entries[0].status).toBe('Under review');
    expect(disputed.entries[0].statusHistory?.some((h) => h.reason.includes('Disputed:'))).toBe(true);
  });

  it('masks individual recruiter emails on the public ledger while preserving full company domains', () => {
    expect(maskPublicEmail('hr@g00gle-hr.com', 'email')).toBe('h***@g00gle-hr.com');
    expect(maskPublicEmail('Apex Global Placements', 'company')).toBe('Apex Global Placements');
  });

  it('performs exact case-insensitive lookups (no substring matching)', () => {
    const state: BlacklistState = {
      entries: [
        {
          target: 'recruiter@fakecorp.com',
          targetType: 'email',
          status: 'Confirmed fraud',
          reportCount: 3,
          evidenceHashes: [sampleHash1],
          reports: [],
          ecosystemRisk: 90,
          lastUpdated: new Date().toISOString(),
        },
      ],
      reports: [],
    };

    expect(isBlacklisted('fakecorp', state.entries).isListed).toBe(false);
    expect(isBlacklisted('  RECRUITER@FAKECORP.COM  ', state.entries).isListed).toBe(true);
  });
});

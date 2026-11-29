import { describe, it, expect } from 'vitest';
import {
  submitFraudReport,
  isValidEvidenceHash,
  isBlacklisted,
  confirmFraudByHr,
  type BlacklistState,
} from '../src/core/blacklist';

describe('Blacklist & Fraud Intelligence Ledger', () => {
  const sampleHash1 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const sampleHash2 = 'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1';
  const sampleHash3 = 'c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2';

  const initialState: BlacklistState = {
    entries: [],
    reports: [],
  };

  it('validates 64-character hexadecimal SHA-256 evidence hashes and rejects invalid ones', () => {
    expect(isValidEvidenceHash(sampleHash1)).toBe(true);
    expect(isValidEvidenceHash('not-a-hash')).toBe(false);
    expect(isValidEvidenceHash('a1b2c3')).toBe(false);
    expect(isValidEvidenceHash(sampleHash1 + '1234')).toBe(false);
    expect(isValidEvidenceHash('z'.repeat(64))).toBe(false);
  });

  it('rejects fraud report submission with invalid evidence hash', () => {
    const res = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        reason: 'Demanded advance fees',
        evidenceHash: 'invalid-hash',
        reporterRole: 'candidate',
      },
      initialState
    );

    expect(res.success).toBe(false);
    expect(res.error).toContain('Invalid evidence hash');
  });

  it('rejects duplicate (target, evidenceHash) submissions', () => {
    const firstSubmission = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        reason: 'Demanded advance fees',
        evidenceHash: sampleHash1,
        reporterRole: 'candidate',
      },
      initialState
    );

    expect(firstSubmission.success).toBe(true);

    const duplicateSubmission = submitFraudReport(
      {
        target: 'fraud@fakeagency.com',
        targetType: 'email',
        reason: 'Second duplicate report attempt',
        evidenceHash: sampleHash1,
        reporterRole: 'candidate',
      },
      firstSubmission.updatedState
    );

    expect(duplicateSubmission.success).toBe(false);
    expect(duplicateSubmission.error).toContain('already exists');
  });

  it('places target Under Review on first report and escalates to Verified Fraud at 3 distinct evidenced reports', () => {
    // 1st report
    const s1 = submitFraudReport(
      {
        target: 'scammer@quickjobs.org',
        targetType: 'email',
        reason: 'Report 1',
        evidenceHash: sampleHash1,
        reporterRole: 'candidate',
      },
      initialState
    );

    expect(s1.success).toBe(true);
    const entry1 = s1.updatedState.entries.find((e) => e.target === 'scammer@quickjobs.org');
    expect(entry1?.status).toBe('Under Review');
    expect(entry1?.reportCount).toBe(1);

    // 2nd report with distinct evidence hash
    const s2 = submitFraudReport(
      {
        target: 'scammer@quickjobs.org',
        targetType: 'email',
        reason: 'Report 2',
        evidenceHash: sampleHash2,
        reporterRole: 'candidate',
      },
      s1.updatedState
    );

    const entry2 = s2.updatedState.entries.find((e) => e.target === 'scammer@quickjobs.org');
    expect(entry2?.status).toBe('Under Review');
    expect(entry2?.reportCount).toBe(2);

    // 3rd report with distinct evidence hash
    const s3 = submitFraudReport(
      {
        target: 'scammer@quickjobs.org',
        targetType: 'email',
        reason: 'Report 3',
        evidenceHash: sampleHash3,
        reporterRole: 'candidate',
      },
      s2.updatedState
    );

    const entry3 = s3.updatedState.entries.find((e) => e.target === 'scammer@quickjobs.org');
    expect(entry3?.status).toBe('Verified Fraud');
    expect(entry3?.reportCount).toBe(3);
  });

  it('escalates to Verified Fraud immediately when confirmed by HR', () => {
    const s1 = submitFraudReport(
      {
        target: 'phisher@spoofed-domain.com',
        targetType: 'email',
        reason: 'Candidate complaint',
        evidenceHash: sampleHash1,
        reporterRole: 'candidate',
      },
      initialState
    );

    expect(s1.updatedState.entries[0].status).toBe('Under Review');

    const confirmedState = confirmFraudByHr('phisher@spoofed-domain.com', s1.updatedState);
    expect(confirmedState.entries[0].status).toBe('Verified Fraud');
  });

  it('performs case-insensitive lookups on blacklist entries', () => {
    const state: BlacklistState = {
      entries: [
        {
          target: 'recruiter@fakecorp.com',
          targetType: 'email',
          status: 'Verified Fraud',
          reportCount: 3,
          evidenceHashes: [sampleHash1],
          reports: [],
          ecosystemRisk: 80,
          lastUpdated: new Date().toISOString(),
        },
      ],
      reports: [],
    };

    expect(isBlacklisted('RECRUITER@FAKECORP.COM', state.entries).isListed).toBe(true);
    expect(isBlacklisted('Recruiter@FakeCorp.com', state.entries).isListed).toBe(true);
    expect(isBlacklisted('other@legit.com', state.entries).isListed).toBe(false);
  });

  it('regression: exact matching only (no substring matching for a, net, corp, apex) and HR report is Under Review', () => {
    const state: BlacklistState = {
      entries: [
        {
          target: 'recruiter@fakecorp.com',
          targetType: 'email',
          status: 'Verified Fraud',
          reportCount: 3,
          evidenceHashes: [sampleHash1],
          reports: [],
          ecosystemRisk: 90,
          lastUpdated: new Date().toISOString(),
        },
        {
          target: 'Apex Global Placements',
          targetType: 'company',
          status: 'Verified Fraud',
          reportCount: 3,
          evidenceHashes: [sampleHash2],
          reports: [],
          ecosystemRisk: 90,
          lastUpdated: new Date().toISOString(),
        },
      ],
      reports: [],
    };

    // Substrings must NOT match
    expect(isBlacklisted('a', state.entries).isListed).toBe(false);
    expect(isBlacklisted('net', state.entries).isListed).toBe(false);
    expect(isBlacklisted('corp', state.entries).isListed).toBe(false);
    expect(isBlacklisted('apex', state.entries).isListed).toBe(false);
    expect(isBlacklisted('fakecorp', state.entries).isListed).toBe(false);

    // Exact matches MUST match (case-insensitive and trimmed)
    expect(isBlacklisted('  recruiter@fakecorp.com  ', state.entries).isListed).toBe(true);
    expect(isBlacklisted('RECRUITER@FAKECORP.COM', state.entries).isListed).toBe(true);
    expect(isBlacklisted('Apex Global Placements', state.entries).isListed).toBe(true);
    expect(isBlacklisted('apex global placements', state.entries).isListed).toBe(true);

    // Report submitted by role 'hr' goes to Under Review (not Verified Fraud)
    const hrReport = submitFraudReport(
      {
        target: 'new-suspect@domain.com',
        targetType: 'email',
        reason: 'HR observed fraudulent activity',
        evidenceHash: sampleHash3,
        reporterRole: 'hr',
      },
      initialState
    );

    expect(hrReport.success).toBe(true);
    expect(hrReport.updatedState.entries[0].status).toBe('Under Review');
  });
});

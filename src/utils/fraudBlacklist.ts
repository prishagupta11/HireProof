/**
 * @file src/utils/fraudBlacklist.ts
 * Evidence-backed fraud reporting and Community Fraud Blacklist validation.
 * Enforces 64-character SHA-256 cryptographic evidence digests on every report.
 */

import type { BlacklistEntry, FraudReport, Role } from '../types';
import {
  EVIDENCE_HASH_REGEX,
  ESCALATION_REPORT_THRESHOLD,
  isValidEvidenceHash,
  isBlacklisted,
  computeEcosystemRisk,
  submitFraudReport,
  confirmFraudByHr,
  type BlacklistState,
} from '../core/blacklist';

export interface FraudReportSubmission {
  target: string;
  targetType: 'email' | 'company';
  reason: string;
  evidenceHash: string;
  reporterRole: Role;
}

export interface FraudReportResult {
  success: boolean;
  error?: string;
  updatedState: BlacklistState;
}

/**
 * Validates that a fraud report includes a valid 64-character SHA-256 evidence
 * fingerprint and submits it to the Community Fraud Blacklist state.
 *
 * @param report - Fraud report payload with target, reason, evidenceHash, and reporterRole.
 * @param state - Current blacklist entries and fraud reports.
 * @returns Submission result containing updated state or a descriptive validation error.
 */
export function validateEvidenceAndSubmitReport(
  report: FraudReportSubmission,
  state: BlacklistState
): FraudReportResult {
  if (!isValidEvidenceHash(report.evidenceHash)) {
    return {
      success: false,
      error: 'Invalid evidence hash: Must be a valid 64-character hexadecimal SHA-256 digest.',
      updatedState: state,
    };
  }

  return submitFraudReport(report, state);
}

/**
 * Returns only blacklist entries backed by at least one valid SHA-256 evidence hash.
 *
 * @param entries - Candidate list of Community Fraud Blacklist entries.
 * @returns Filtered entries guaranteed to carry cryptographic evidence hashes.
 */
export function getEvidenceBackedBlacklistEntries(entries: BlacklistEntry[]): BlacklistEntry[] {
  return entries.filter(
    (entry) =>
      Array.isArray(entry.evidenceHashes) &&
      entry.evidenceHashes.length > 0 &&
      entry.evidenceHashes.every((hash) => isValidEvidenceHash(hash))
  );
}

export {
  EVIDENCE_HASH_REGEX,
  ESCALATION_REPORT_THRESHOLD,
  isValidEvidenceHash,
  isBlacklisted,
  computeEcosystemRisk,
  submitFraudReport,
  confirmFraudByHr,
  type BlacklistState,
  type FraudReport,
};

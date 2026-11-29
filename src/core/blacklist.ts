/**
 * @file src/core/blacklist.ts
 * Community fraud reporting, blacklist state management, and trust escalation logic.
 * Enforces cryptographic evidence hash validation and strict exact-match verification.
 */

import type { BlacklistEntry, FraudReport, Role } from '../types';

export const EVIDENCE_HASH_REGEX = /^[0-9a-fA-F]{64}$/;
export const ESCALATION_REPORT_THRESHOLD = 3;

export interface BlacklistState {
  entries: BlacklistEntry[];
  reports: FraudReport[];
}

/**
 * Validates whether an evidence hash is a 64-character hexadecimal SHA-256 string.
 *
 * @param hash - Evidence hash string.
 * @returns True if valid hex SHA-256 hash.
 */
export function isValidEvidenceHash(hash: string): boolean {
  if (!hash || typeof hash !== 'string') {
    return false;
  }
  return EVIDENCE_HASH_REGEX.test(hash.trim());
}

/**
 * Checks if a target (email or company) is listed in the blacklist (exact, case-insensitive, trimmed matching).
 * Zero substring matching in either direction.
 *
 * @param target - Email or company name.
 * @param entries - List of blacklist entries.
 * @returns Object with isListed boolean and matched entry if present.
 */
export function isBlacklisted(
  target: string,
  entries: BlacklistEntry[]
): { isListed: boolean; entry?: BlacklistEntry } {
  if (!target || !entries || entries.length === 0) {
    return { isListed: false };
  }

  const cleanTarget = target.trim().toLowerCase();
  const entry = entries.find((e) => e.target.trim().toLowerCase() === cleanTarget);

  return {
    isListed: !!entry,
    entry,
  };
}

/**
 * Computes the ecosystem risk score (0-100) for an entity based on community reports.
 *
 * @param target - Email or company name.
 * @param reports - All logged fraud reports.
 * @returns Calculated risk score between 0 and 100.
 */
export function computeEcosystemRisk(target: string, reports: FraudReport[]): number {
  if (!target || !reports || reports.length === 0) {
    return 0;
  }

  const cleanTarget = target.trim().toLowerCase();
  const matchingReports = reports.filter(
    (r) => r.target.trim().toLowerCase() === cleanTarget
  );

  if (matchingReports.length === 0) {
    return 0;
  }

  // Base score: 25 for first report + 25 for each distinct evidenced report up to 100
  const distinctHashes = new Set(matchingReports.map((r) => r.evidenceHash.toLowerCase()));
  const risk = Math.min(100, 20 + distinctHashes.size * 25);
  return risk;
}

/**
 * Submits a new community fraud report, validates cryptographic evidence,
 * rejects duplicates, and escalates entry status.
 * All submissions (including HR reporter) enter 'Under Review'.
 * Escalation to 'Verified Fraud' requires >= 3 distinct evidenced reports or explicit confirmFraudByHr.
 *
 * @param reportData - Incoming report payload.
 * @param state - Current blacklist state.
 * @returns Result object with updated state or validation error.
 */
export function submitFraudReport(
  reportData: {
    target: string;
    targetType: 'email' | 'company';
    reason: string;
    evidenceHash: string;
    reporterRole: Role;
  },
  state: BlacklistState
): { success: boolean; error?: string; updatedState: BlacklistState } {
  const { target, targetType, reason, evidenceHash, reporterRole } = reportData;

  if (!target || target.trim().length === 0) {
    return { success: false, error: 'Target email or company name is required.', updatedState: state };
  }

  if (!reason || reason.trim().length < 5) {
    return { success: false, error: 'Detailed fraud reason is required (minimum 5 characters).', updatedState: state };
  }

  if (!isValidEvidenceHash(evidenceHash)) {
    return {
      success: false,
      error: 'Invalid evidence hash: Must be a valid 64-character hexadecimal SHA-256 digest.',
      updatedState: state,
    };
  }

  const cleanTarget = target.trim();
  const cleanHash = evidenceHash.trim().toLowerCase();

  // Check for duplicate (target, evidenceHash) pair (case-insensitive)
  const isDuplicate = state.reports.some(
    (r) => r.target.trim().toLowerCase() === cleanTarget.toLowerCase() && r.evidenceHash.toLowerCase() === cleanHash
  );

  if (isDuplicate) {
    return {
      success: false,
      error: 'A fraud report with this exact target and evidence hash already exists.',
      updatedState: state,
    };
  }

  const newReport: FraudReport = {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: cleanTarget,
    targetType,
    reason: reason.trim(),
    evidenceHash: cleanHash,
    reporterRole,
    timestamp: new Date().toISOString(),
    status: 'Under Review',
  };

  const updatedReports = [newReport, ...state.reports];

  // Update or insert blacklist entry
  const existingEntryIndex = state.entries.findIndex(
    (e) => e.target.trim().toLowerCase() === cleanTarget.toLowerCase()
  );

  const relatedReports = updatedReports.filter(
    (r) => r.target.trim().toLowerCase() === cleanTarget.toLowerCase()
  );

  const distinctHashes = Array.from(new Set(relatedReports.map((r) => r.evidenceHash.toLowerCase())));
  const shouldEscalateToVerified = distinctHashes.length >= ESCALATION_REPORT_THRESHOLD;

  const currentStatus = shouldEscalateToVerified ? 'Verified Fraud' : 'Under Review';
  const updatedEcosystemRisk = computeEcosystemRisk(cleanTarget, updatedReports);

  let updatedEntries = [...state.entries];

  if (existingEntryIndex >= 0) {
    const existing = updatedEntries[existingEntryIndex];
    const finalStatus =
      existing.status === 'Verified Fraud' || shouldEscalateToVerified
        ? 'Verified Fraud'
        : currentStatus;

    updatedEntries[existingEntryIndex] = {
      ...existing,
      status: finalStatus,
      reportCount: relatedReports.length,
      evidenceHashes: distinctHashes,
      reports: relatedReports,
      ecosystemRisk: updatedEcosystemRisk,
      lastUpdated: new Date().toISOString(),
    };
  } else {
    const newEntry: BlacklistEntry = {
      target: cleanTarget,
      targetType,
      status: currentStatus,
      reportCount: relatedReports.length,
      evidenceHashes: distinctHashes,
      reports: relatedReports,
      ecosystemRisk: updatedEcosystemRisk,
      lastUpdated: new Date().toISOString(),
    };
    updatedEntries = [newEntry, ...updatedEntries];
  }

  return {
    success: true,
    updatedState: {
      entries: updatedEntries,
      reports: updatedReports,
    },
  };
}

/**
 * Directly escalates a blacklist entry to 'Verified Fraud' when confirmed by an authorized HR verifier.
 *
 * @param target - Target email or company.
 * @param state - Current blacklist state.
 * @returns Updated blacklist state.
 */
export function confirmFraudByHr(target: string, state: BlacklistState): BlacklistState {
  const cleanTarget = target.trim().toLowerCase();
  const updatedEntries = state.entries.map((entry) => {
    if (entry.target.trim().toLowerCase() === cleanTarget) {
      return {
        ...entry,
        status: 'Verified Fraud' as const,
        ecosystemRisk: 100,
        lastUpdated: new Date().toISOString(),
      };
    }
    return entry;
  });

  const updatedReports = state.reports.map((report) => {
    if (report.target.trim().toLowerCase() === cleanTarget) {
      return {
        ...report,
        status: 'Verified Fraud' as const,
      };
    }
    return report;
  });

  return {
    entries: updatedEntries,
    reports: updatedReports,
  };
}

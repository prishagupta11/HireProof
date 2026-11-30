/**
 * @file src/core/blacklist.ts
 * Community fraud reporting, due-process status workflow, rate limiting,
 * and email masking for the Public Transparency Ledger.
 *
 * Workflow: Reported -> Under review -> Confirmed fraud | Dismissed
 * Confirmation requires >= 2 independent reporter accounts (weighted >= 2.0,
 * where accounts < 24h old count as 0.5 weight) AND either moderator confirmation
 * or the named company's verified HR stating "We did not issue this".
 */

import type {
  BlacklistEntry,
  BlacklistStatus,
  FraudReport,
  PublicReply,
  Role,
} from '../types';

export const EVIDENCE_HASH_REGEX = /^[0-9a-fA-F]{64}$/;
export const PLACEHOLDER_HASH_REGEX = /^0{64}$/;
export const MAX_REPORTS_PER_HOUR = 3;
export const MAX_REPORT_DESCRIPTION_LENGTH = 500;
export const MIN_REPORT_DESCRIPTION_LENGTH = 10;
export const ACCOUNT_MATURITY_MS = 24 * 60 * 60 * 1000;
export const MIN_INDEPENDENT_REPORTERS = 2;
export const MIN_WEIGHTED_REPORTS_FOR_CONFIRMATION = 2;

export interface BlacklistState {
  entries: BlacklistEntry[];
  reports: FraudReport[];
}

export interface SubmitReportInput {
  target: string;
  targetType: 'email' | 'company';
  category?: string;
  reason: string;
  incidentDate?: string;
  evidenceHash: string;
  reporterId: string;
  reporterRole: Role;
  reporterAccountCreatedAt?: string;
  now?: number;
}

/**
 * Validates whether an evidence hash is a valid 64-character hex SHA-256 string
 * and rejects empty or all-zero placeholder hashes.
 */
export function isValidEvidenceHash(hash: string): boolean {
  if (!hash || typeof hash !== 'string') {
    return false;
  }
  const clean = hash.trim();
  if (!EVIDENCE_HASH_REGEX.test(clean)) {
    return false;
  }
  if (PLACEHOLDER_HASH_REGEX.test(clean)) {
    return false;
  }
  return true;
}

/**
 * Masks individual recruiter email addresses for public ledger display
 * (e.g. `hr@g00gle-hr.com` -> `h***@g00gle-hr.com`), while leaving company names/domains intact.
 */
export function maskPublicEmail(target: string, targetType?: 'email' | 'company'): string {
  if (!target) return '';
  const trimmed = target.trim();
  if (targetType === 'company' || !trimmed.includes('@')) {
    return trimmed;
  }
  const [local, domain] = trimmed.split('@');
  if (!local || !domain) return trimmed;
  return `${local.charAt(0)}***@${domain}`;
}

/**
 * Checks if a target (email or company) is listed in the blacklist (exact, case-insensitive).
 * Dismissed entries are not considered active blacklist matches.
 */
export function isBlacklisted(
  target: string,
  entries: BlacklistEntry[]
): { isListed: boolean; entry?: BlacklistEntry } {
  if (!target || !entries || entries.length === 0) {
    return { isListed: false };
  }

  const cleanTarget = target.trim().toLowerCase();
  const entry = entries.find(
    (e) => e.target.trim().toLowerCase() === cleanTarget && e.status !== 'Dismissed'
  );

  return {
    isListed: !!entry,
    entry,
  };
}

/**
 * Computes the ecosystem risk score (0-100) for an entity based on weighted community reports.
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

  const totalWeight = matchingReports.reduce((sum, r) => sum + (r.weight ?? 1), 0);
  return Math.min(100, Math.round(20 + totalWeight * 25));
}

/**
 * Computes independent reporter count and age-adjusted weight for a target's reports.
 */
export function computeReporterWeightSummary(reports: FraudReport[]): {
  independentReporters: number;
  totalWeight: number;
} {
  const byReporter = new Map<string, number>();
  for (const r of reports) {
    const key = r.reporterId || r.id;
    const w = r.weight ?? 1;
    byReporter.set(key, Math.max(byReporter.get(key) ?? 0, w));
  }
  let totalWeight = 0;
  for (const w of byReporter.values()) {
    totalWeight += w;
  }
  return {
    independentReporters: byReporter.size,
    totalWeight,
  };
}

/**
 * Submits a new community fraud report enforcing:
 * - Signed-in account required (`reporterId`)
 * - One report per account per target
 * - Max 3 reports per hour per account
 * - Validated SHA-256 evidence hash (no empty/placeholder hashes)
 * - 500-character max description (min 10 chars) and incident date
 * - Account age < 24h counts as 0.5 weight
 * - Status starts at `Reported` (never auto-confirms from hash count alone)
 */
export function submitFraudReport(
  reportData: SubmitReportInput,
  state: BlacklistState
): { success: boolean; error?: string; updatedState: BlacklistState } {
  const {
    target,
    targetType,
    category = 'Other',
    reason,
    incidentDate,
    evidenceHash,
    reporterId,
    reporterRole,
    reporterAccountCreatedAt,
    now = Date.now(),
  } = reportData;

  if (!reporterId || !reporterId.trim()) {
    return {
      success: false,
      error: 'A signed-in account is required to submit a fraud report.',
      updatedState: state,
    };
  }

  if (!target || target.trim().length === 0) {
    return { success: false, error: 'Target email or company name is required.', updatedState: state };
  }

  const cleanReason = (reason || '').trim();
  if (cleanReason.length < MIN_REPORT_DESCRIPTION_LENGTH) {
    return {
      success: false,
      error: `Detailed description is required (minimum ${MIN_REPORT_DESCRIPTION_LENGTH} characters).`,
      updatedState: state,
    };
  }
  if (cleanReason.length > MAX_REPORT_DESCRIPTION_LENGTH) {
    return {
      success: false,
      error: `Description must be ${MAX_REPORT_DESCRIPTION_LENGTH} characters or fewer.`,
      updatedState: state,
    };
  }

  if (incidentDate !== undefined && !incidentDate.trim()) {
    return { success: false, error: 'Incident date is required.', updatedState: state };
  }

  if (!isValidEvidenceHash(evidenceHash)) {
    return {
      success: false,
      error: 'Invalid evidence hash: Must be a valid non-placeholder 64-character hexadecimal SHA-256 digest.',
      updatedState: state,
    };
  }

  const cleanTarget = target.trim();
  const cleanHash = evidenceHash.trim().toLowerCase();
  const cleanReporterId = reporterId.trim();

  // 1. One report per account per target
  const alreadyReportedTarget = state.reports.some(
    (r) =>
      r.reporterId === cleanReporterId &&
      r.target.trim().toLowerCase() === cleanTarget.toLowerCase()
  );
  if (alreadyReportedTarget) {
    return {
      success: false,
      error: 'You have already submitted a report for this target (one report per account per target).',
      updatedState: state,
    };
  }

  // 2. Max 3 reports per hour per account
  const oneHourAgo = now - 3600 * 1000;
  const recentByAccount = state.reports.filter(
    (r) => r.reporterId === cleanReporterId && new Date(r.timestamp).getTime() >= oneHourAgo
  );
  if (recentByAccount.length >= MAX_REPORTS_PER_HOUR) {
    return {
      success: false,
      error: 'Rate limit exceeded: Maximum 3 reports per hour per account.',
      updatedState: state,
    };
  }

  // 3. Reject duplicate (target, evidenceHash)
  const isDuplicateHash = state.reports.some(
    (r) =>
      r.target.trim().toLowerCase() === cleanTarget.toLowerCase() &&
      r.evidenceHash.toLowerCase() === cleanHash
  );
  if (isDuplicateHash) {
    return {
      success: false,
      error: 'A fraud report with this exact target and evidence hash already exists.',
      updatedState: state,
    };
  }

  // 4. Account age weight (< 24h => 0.5, otherwise 1.0)
  let weight = 1;
  if (reporterAccountCreatedAt) {
    const createdMs = new Date(reporterAccountCreatedAt).getTime();
    if (!isNaN(createdMs) && now - createdMs < ACCOUNT_MATURITY_MS) {
      weight = 0.5;
    }
  }

  const timestamp = new Date(now).toISOString();
  const newReport: FraudReport = {
    id: `rep-${now}-${Math.random().toString(36).slice(2, 7)}`,
    target: cleanTarget,
    targetType,
    category,
    reason: cleanReason,
    incidentDate: incidentDate?.trim() || timestamp.slice(0, 10),
    evidenceHash: cleanHash,
    reporterId: cleanReporterId,
    reporterRole,
    reporterAccountCreatedAt,
    weight,
    timestamp,
    status: 'Reported',
  };

  const updatedReports = [newReport, ...state.reports];
  const existingEntryIndex = state.entries.findIndex(
    (e) => e.target.trim().toLowerCase() === cleanTarget.toLowerCase()
  );

  const relatedReports = updatedReports.filter(
    (r) => r.target.trim().toLowerCase() === cleanTarget.toLowerCase()
  );
  const distinctHashes = Array.from(new Set(relatedReports.map((r) => r.evidenceHash.toLowerCase())));
  const updatedEcosystemRisk = computeEcosystemRisk(cleanTarget, updatedReports);

  let updatedEntries = [...state.entries];

  if (existingEntryIndex >= 0) {
    const existing = updatedEntries[existingEntryIndex];
    const nextStatus: BlacklistStatus =
      existing.status === 'Confirmed fraud' || existing.status === 'Verified Fraud'
        ? existing.status
        : 'Under review';

    const nextHistory = [
      ...(existing.statusHistory || []),
      {
        status: nextStatus,
        actor: cleanReporterId,
        timestamp,
        reason: `Additional report submitted (${category}).`,
      },
    ];

    updatedEntries[existingEntryIndex] = {
      ...existing,
      status: nextStatus,
      reportCount: relatedReports.length,
      evidenceHashes: distinctHashes,
      reports: relatedReports,
      statusHistory: nextHistory,
      ecosystemRisk: updatedEcosystemRisk,
      lastUpdated: timestamp,
    };
  } else {
    const newEntry: BlacklistEntry = {
      target: cleanTarget,
      targetType,
      status: 'Reported',
      reportCount: relatedReports.length,
      evidenceHashes: distinctHashes,
      reports: relatedReports,
      statusHistory: [
        {
          status: 'Reported',
          actor: cleanReporterId,
          timestamp,
          reason: `Initial report submitted (${category}).`,
        },
      ],
      publicReplies: [],
      ecosystemRisk: updatedEcosystemRisk,
      lastUpdated: timestamp,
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
 * Transitions a listing to `Confirmed fraud` ONLY when:
 * (a) >= 2 independent reporter accounts with combined weight >= 2.0 exist, AND
 * (b) a moderator confirms OR the named company's verified HR states "We did not issue this".
 */
export function confirmFraudListing(
  target: string,
  actor: string,
  options: {
    isModerator?: boolean;
    isVerifiedCompanyHr?: boolean;
    denialStatement?: string;
    now?: number;
  },
  state: BlacklistState
): { success: boolean; error?: string; updatedState: BlacklistState } {
  const cleanTarget = target.trim().toLowerCase();
  const entry = state.entries.find((e) => e.target.trim().toLowerCase() === cleanTarget);
  if (!entry) {
    return { success: false, error: 'Listing not found.', updatedState: state };
  }

  const { independentReporters, totalWeight } = computeReporterWeightSummary(entry.reports);
  if (
    independentReporters < MIN_INDEPENDENT_REPORTERS ||
    totalWeight < MIN_WEIGHTED_REPORTS_FOR_CONFIRMATION
  ) {
    return {
      success: false,
      error: `Confirmation requires at least ${MIN_INDEPENDENT_REPORTERS} independent reporter accounts (weighted >= ${MIN_WEIGHTED_REPORTS_FOR_CONFIRMATION}). Currently ${independentReporters} account(s), weight ${totalWeight}.`,
      updatedState: state,
    };
  }

  const hasCompanyDenial =
    Boolean(options.isVerifiedCompanyHr) &&
    Boolean(options.denialStatement?.toLowerCase().includes('we did not issue this'));

  if (!options.isModerator && !hasCompanyDenial) {
    return {
      success: false,
      error: 'Confirmation requires either a moderator or the named company\'s verified HR stating "We did not issue this".',
      updatedState: state,
    };
  }

  const timestamp = new Date(options.now ?? Date.now()).toISOString();
  const reason = hasCompanyDenial
    ? options.denialStatement!.trim()
    : 'Confirmed by moderator after multi-account evidence review.';

  const updatedEntries = state.entries.map((e) =>
    e.target.trim().toLowerCase() === cleanTarget
      ? {
          ...e,
          status: 'Confirmed fraud' as const,
          ecosystemRisk: 100,
          lastUpdated: timestamp,
          statusHistory: [
            ...(e.statusHistory || []),
            { status: 'Confirmed fraud' as const, actor, timestamp, reason },
          ],
        }
      : e
  );

  const updatedReports = state.reports.map((r) =>
    r.target.trim().toLowerCase() === cleanTarget
      ? { ...r, status: 'Confirmed fraud' as const }
      : r
  );

  return {
    success: true,
    updatedState: { entries: updatedEntries, reports: updatedReports },
  };
}

/**
 * Dismisses a listing, recording actor, time, and reason in statusHistory.
 */
export function dismissFraudListing(
  target: string,
  actor: string,
  reason: string,
  state: BlacklistState,
  now = Date.now()
): BlacklistState {
  const cleanTarget = target.trim().toLowerCase();
  const timestamp = new Date(now).toISOString();
  return {
    entries: state.entries.map((e) =>
      e.target.trim().toLowerCase() === cleanTarget
        ? {
            ...e,
            status: 'Dismissed' as const,
            lastUpdated: timestamp,
            statusHistory: [
              ...(e.statusHistory || []),
              { status: 'Dismissed' as const, actor, timestamp, reason: reason.trim() },
            ],
          }
        : e
    ),
    reports: state.reports.map((r) =>
      r.target.trim().toLowerCase() === cleanTarget ? { ...r, status: 'Dismissed' as const } : r
    ),
  };
}

/**
 * Posts a public due-process reply from the listed company or recruiter domain.
 */
export function addPublicReply(
  target: string,
  reply: { author: string; role: string; message: string },
  state: BlacklistState,
  now = Date.now()
): BlacklistState {
  const cleanTarget = target.trim().toLowerCase();
  const timestamp = new Date(now).toISOString();
  const newReply: PublicReply = {
    id: `reply-${now}-${Math.random().toString(36).slice(2, 6)}`,
    author: reply.author.trim(),
    role: reply.role.trim(),
    message: reply.message.trim(),
    timestamp,
  };

  return {
    ...state,
    entries: state.entries.map((e) =>
      e.target.trim().toLowerCase() === cleanTarget
        ? {
            ...e,
            publicReplies: [...(e.publicReplies || []), newReply],
            lastUpdated: timestamp,
          }
        : e
    ),
  };
}

/**
 * Disputes a listing, returning it to `Under review` and recording the dispute in `statusHistory`.
 */
export function disputeBlacklistListing(
  target: string,
  actor: string,
  reason: string,
  state: BlacklistState,
  now = Date.now()
): BlacklistState {
  const cleanTarget = target.trim().toLowerCase();
  const timestamp = new Date(now).toISOString();

  return {
    entries: state.entries.map((e) =>
      e.target.trim().toLowerCase() === cleanTarget
        ? {
            ...e,
            status: 'Under review' as const,
            lastUpdated: timestamp,
            statusHistory: [
              ...(e.statusHistory || []),
              {
                status: 'Under review' as const,
                actor,
                timestamp,
                reason: `Disputed: ${reason.trim()}`,
              },
            ],
          }
        : e
    ),
    reports: state.reports.map((r) =>
      r.target.trim().toLowerCase() === cleanTarget
        ? { ...r, status: 'Under review' as const }
        : r
    ),
  };
}

/**
 * HR confirmation helper requiring the multi-account threshold plus verified HR denial.
 */
export function confirmFraudByHr(
  target: string,
  state: BlacklistState,
  actor = 'Verified HR Representative'
): BlacklistState {
  const res = confirmFraudListing(
    target,
    actor,
    { isVerifiedCompanyHr: true, denialStatement: 'We did not issue this.' },
    state
  );
  return res.updatedState;
}

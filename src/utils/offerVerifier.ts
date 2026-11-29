/**
 * @file src/utils/offerVerifier.ts
 * Focused offer verification module providing structured reason codes,
 * deterministic trust scoring, and plain-language verdict summaries.
 */

import type { OfferMetadata, VerificationContext, VerificationResult } from '../types';
import {
  runVerification,
  checkExactDuplicate,
  INITIAL_SCORE,
  SCORE_DUPLICATE_CAP,
  PENALTY_EXACT_DUPLICATE,
  PENALTY_FREE_MAIL,
  PENALTY_LOOKALIKE_DOMAIN,
  PENALTY_DOMAIN_MISMATCH,
  PENALTY_COMPENSATION_OUTLIER,
  PENALTY_PER_MISSING_CLAUSE,
  MAX_CLAUSE_PENALTY,
  PENALTY_BLACKLIST_VERIFIED_FRAUD,
  PENALTY_BLACKLIST_UNDER_REVIEW,
  MAX_ECOSYSTEM_RISK_PENALTY,
  GENUINE_THRESHOLD,
  CAUTION_THRESHOLD,
  type VerificationInput,
} from '../core/detection';

/**
 * Structured reason codes emitted by the OfferTrust verification engine
 * across all four fraud and authenticity pillars.
 */
export const OFFER_REASON_CODES = {
  EXACT_DUPLICATE_HASH: 'EXACT_DUPLICATE_HASH',
  DOMAIN_LOOKALIKE: 'DOMAIN_LOOKALIKE',
  DOMAIN_FREE_MAIL: 'DOMAIN_FREE_MAIL',
  DOMAIN_MISMATCH: 'DOMAIN_MISMATCH',
  RECRUITER_EMAIL_MISSING: 'RECRUITER_EMAIL_MISSING',
  RECRUITER_EMAIL_INVALID: 'RECRUITER_EMAIL_INVALID',
  COMPENSATION_OUTLIER_HIGH: 'COMPENSATION_OUTLIER_HIGH',
  COMPENSATION_OUTLIER_LOW: 'COMPENSATION_OUTLIER_LOW',
  MISSING_CONTRACT_CLAUSES: 'MISSING_CONTRACT_CLAUSES',
  BLACKLIST_VERIFIED_FRAUD: 'BLACKLIST_VERIFIED_FRAUD',
  BLACKLIST_UNDER_REVIEW: 'BLACKLIST_UNDER_REVIEW',
  COMMUNITY_ECOSYSTEM_RISK: 'COMMUNITY_ECOSYSTEM_RISK',
  SEVERITY_CAP: 'SEVERITY_CAP',
} as const;

export type OfferReasonCode = (typeof OFFER_REASON_CODES)[keyof typeof OFFER_REASON_CODES];

export interface StructuredVerificationReport {
  result: VerificationResult;
  reasonCodes: string[];
  isDuplicate: boolean;
  hasDomainAnomaly: boolean;
  hasCompensationAnomaly: boolean;
  hasBlacklistMatch: boolean;
}

/**
 * Runs the offer verification engine and returns both the calibrated
 * `VerificationResult` and explicit structured reason-code flags.
 *
 * @param input - Normalized offer text, SHA-256 hash, metadata, and optional draft ID.
 * @param context - Existing offers, official domain registry, blacklist, and fraud reports.
 * @returns Structured verification report with reason codes and pillar flags.
 */
export function verifyOfferWithReasons(
  input: VerificationInput,
  context: VerificationContext
): StructuredVerificationReport {
  const result = runVerification(input, context);
  const reasonCodes = result.findings.map((f) => f.ruleId);

  return {
    result,
    reasonCodes,
    isDuplicate: reasonCodes.includes(OFFER_REASON_CODES.EXACT_DUPLICATE_HASH),
    hasDomainAnomaly: reasonCodes.some((code) =>
      code === OFFER_REASON_CODES.DOMAIN_LOOKALIKE ||
      code === OFFER_REASON_CODES.DOMAIN_FREE_MAIL ||
      code === OFFER_REASON_CODES.DOMAIN_MISMATCH
    ),
    hasCompensationAnomaly: reasonCodes.some((code) =>
      code === OFFER_REASON_CODES.COMPENSATION_OUTLIER_HIGH ||
      code === OFFER_REASON_CODES.COMPENSATION_OUTLIER_LOW
    ),
    hasBlacklistMatch: reasonCodes.some((code) =>
      code === OFFER_REASON_CODES.BLACKLIST_VERIFIED_FRAUD ||
      code === OFFER_REASON_CODES.BLACKLIST_UNDER_REVIEW
    ),
  };
}

/**
 * Derives a single, plain-language, authoritative summary sentence
 * explaining the primary driver of the verification verdict.
 *
 * @param result - VerificationResult containing trustScore, verdict, and findings.
 * @param metadata - Extracted or user-edited offer metadata.
 * @returns Human-readable verdict summary sentence.
 */
export function getLeadingVerdictSentence(
  result: VerificationResult,
  metadata: OfferMetadata
): string {
  if (result.verdict === 'Duplicate') {
    return 'This offer is an exact duplicate of one already registered.';
  }

  const findings = result.findings;

  // 1. Lookalike domain check
  const hasLookalike = findings.some((f) => f.ruleId === OFFER_REASON_CODES.DOMAIN_LOOKALIKE);
  if (hasLookalike) {
    const domain = metadata.company
      ? `${metadata.company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`
      : 'google.com';
    return `Be careful: the sender's email domain imitates ${domain}.`;
  }

  // 2. Blacklist / Verified Fraud
  const hasBlacklist = findings.some((f) => f.ruleId === OFFER_REASON_CODES.BLACKLIST_VERIFIED_FRAUD);
  if (hasBlacklist) {
    return 'Be careful: this recruiter or organization is on our confirmed scam list.';
  }

  // 3. Upfront fee / Advance fee warning
  const hasFee = findings.some(
    (f) =>
      (f.ruleId === OFFER_REASON_CODES.SEVERITY_CAP && f.message.toLowerCase().includes('fee')) ||
      f.message.toLowerCase().includes('deposit')
  );
  if (hasFee) {
    return 'Be careful: this offer demands upfront payment, which legitimate employers never do.';
  }

  // 4. Missing contractual clauses
  const hasMissingClauses = findings.some((f) => f.ruleId === OFFER_REASON_CODES.MISSING_CONTRACT_CLAUSES);
  if (hasMissingClauses) {
    return 'This offer is missing three standard legal clauses.';
  }

  // 5. Free webmail address
  const hasFreemail = findings.some((f) => f.ruleId === OFFER_REASON_CODES.DOMAIN_FREE_MAIL);
  if (hasFreemail) {
    return "Be careful: the recruiter used a personal email address instead of the company's verified domain.";
  }

  // 6. Domain mismatch
  const hasMismatch = findings.some((f) => f.ruleId === OFFER_REASON_CODES.DOMAIN_MISMATCH);
  if (hasMismatch) {
    return "Be careful: the recruiter's email domain does not match the company named in the offer.";
  }

  // 7. Salary compensation outlier
  const hasOutlier = findings.some((f) => f.ruleId.startsWith('COMPENSATION_OUTLIER'));
  if (hasOutlier) {
    return 'The compensation offered is significantly outside normal industry benchmarks for this role.';
  }

  // 8. General High Risk fallback
  if (result.verdict === 'High Risk') {
    return 'This offer shows critical risk signals and appears to be fraudulent.';
  }

  // 9. General Caution fallback
  if (result.verdict === 'Caution') {
    return 'This offer contains non-standard terms that require caution before signing.';
  }

  return 'This offer looks genuine.';
}

export {
  runVerification,
  checkExactDuplicate,
  INITIAL_SCORE,
  SCORE_DUPLICATE_CAP,
  PENALTY_EXACT_DUPLICATE,
  PENALTY_FREE_MAIL,
  PENALTY_LOOKALIKE_DOMAIN,
  PENALTY_DOMAIN_MISMATCH,
  PENALTY_COMPENSATION_OUTLIER,
  PENALTY_PER_MISSING_CLAUSE,
  MAX_CLAUSE_PENALTY,
  PENALTY_BLACKLIST_VERIFIED_FRAUD,
  PENALTY_BLACKLIST_UNDER_REVIEW,
  MAX_ECOSYSTEM_RISK_PENALTY,
  GENUINE_THRESHOLD,
  CAUTION_THRESHOLD,
};

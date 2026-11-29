/**
 * @file src/core/detection.ts
 * Multi-layer fraudulent offer detection engine and explainable scoring pipeline.
 * Computes deterministic trust scores, severity caps, and actionable findings.
 */

import type { Finding, OfferMetadata, VerificationContext, VerificationResult, Verdict } from '../types';
import { evaluateRecruiterDomain } from './domainRules';
import { evaluateCompensation } from './benchmarks';
import { detectClauses } from './clauses';
import { isBlacklisted, computeEcosystemRisk } from './blacklist';

// Scoring Weights and Penalties
export const INITIAL_SCORE = 100;
export const SCORE_DUPLICATE_CAP = 10;
export const PENALTY_EXACT_DUPLICATE = 90;
export const PENALTY_FREE_MAIL = 35;
export const PENALTY_LOOKALIKE_DOMAIN = 45;
export const PENALTY_DOMAIN_MISMATCH = 30;
export const PENALTY_COMPENSATION_OUTLIER = 20;
export const PENALTY_PER_MISSING_CLAUSE = 5;
export const MAX_CLAUSE_PENALTY = 25;
export const PENALTY_BLACKLIST_VERIFIED_FRAUD = 60;
export const PENALTY_BLACKLIST_UNDER_REVIEW = 25;
export const MAX_ECOSYSTEM_RISK_PENALTY = 15;
export const PENALTY_RECRUITER_EMAIL_MISSING = 10;
export const PENALTY_RECRUITER_EMAIL_INVALID = 30;

// Severity Caps & Thresholds
export const SCORE_CAP_CRITICAL = 39;
export const SCORE_CAP_WARN_HEAVY = 74;
export const HEAVY_DEDUCTION_THRESHOLD = 20;

// Verdict Bands
export const GENUINE_THRESHOLD = 75;
export const CAUTION_THRESHOLD = 40;

export interface VerificationInput {
  rawText: string;
  offerHash: string;
  metadata: OfferMetadata;
  offerId?: string;
}

/**
 * Checks whether an identical offer hash exists in previously recorded offers.
 * Skips comparison against the draft itself when offerId matches.
 *
 * @param hash - SHA-256 hash of normalized offer text or bytes.
 * @param existingOffers - Array of existing offers.
 * @param currentOfferId - Optional ID of current offer to skip self-comparison.
 * @returns True if identical hash is present in other offers.
 */
export function checkExactDuplicate(
  hash: string,
  existingOffers: Array<{ offerHash: string; id?: string }>,
  currentOfferId?: string
): boolean {
  if (!hash || !existingOffers) return false;
  return existingOffers.some((o) => o.offerHash === hash && (!currentOfferId || o.id !== currentOfferId));
}

/**
 * Runs the comprehensive OfferTrust verification pipeline against an offer.
 * Explains every point deduction with clear findings and outputs a 0-100 score.
 *
 * @param input - Offer input details including hash, metadata, and optional offerId.
 * @param context - Global context containing existing offers, domain whitelist, and blacklist.
 * @returns Fully explainable VerificationResult.
 */
export function runVerification(
  input: VerificationInput,
  context: VerificationContext
): VerificationResult {
  const findings: Finding[] = [];

  // 1. Exact Duplicate Hash Check
  const isDuplicate = checkExactDuplicate(input.offerHash, context.existingOffers, input.offerId);
  if (isDuplicate) {
    findings.push({
      ruleId: 'EXACT_DUPLICATE_HASH',
      severity: 'critical',
      pointsDeducted: PENALTY_EXACT_DUPLICATE,
      message: 'Exact duplicate offer hash detected in portal repository. This offer letter matches an existing record.',
    });

    return {
      trustScore: SCORE_DUPLICATE_CAP,
      verdict: 'Duplicate',
      findings,
    };
  }

  // 2. Domain & Email Heuristic Check
  const domainFinding = evaluateRecruiterDomain(
    input.metadata.recruiterEmail,
    input.metadata.company,
    context.officialDomains
  );
  if (domainFinding) {
    findings.push(domainFinding);
  }

  // 3. Compensation Benchmark Outlier Check
  const compFinding = evaluateCompensation(input.metadata.role, input.metadata.baseCtcLpa);
  if (compFinding) {
    findings.push(compFinding);
  }

  // 4. Contractual Clauses Detection
  const clauseResult = detectClauses(input.rawText);
  if (clauseResult.missing.length > 0) {
    const rawClauseDeduction = clauseResult.missing.length * PENALTY_PER_MISSING_CLAUSE;
    const clauseDeduction = Math.min(rawClauseDeduction, MAX_CLAUSE_PENALTY);
    findings.push({
      ruleId: 'MISSING_CONTRACT_CLAUSES',
      severity: clauseResult.missing.length >= 3 ? 'warn' : 'info',
      pointsDeducted: clauseDeduction,
      message: `Missing ${clauseResult.missing.length} standard clause(s): ${clauseResult.missing.join(', ')}.`,
    });
  } else {
    findings.push({
      ruleId: 'ALL_CLAUSES_PRESENT',
      severity: 'info',
      pointsDeducted: 0,
      message: 'All 7 standard statutory and employment protection clauses are present.',
    });
  }

  // 5. Blacklist / Threat Intelligence Check
  const targetEmail = input.metadata.recruiterEmail || '';
  const targetCompany = input.metadata.company || '';

  const emailBlacklist = isBlacklisted(targetEmail, context.blacklistEntries);
  const companyBlacklist = isBlacklisted(targetCompany, context.blacklistEntries);

  const matchedBlacklist = emailBlacklist.isListed
    ? emailBlacklist.entry
    : companyBlacklist.isListed
    ? companyBlacklist.entry
    : null;

  if (matchedBlacklist) {
    if (matchedBlacklist.status === 'Verified Fraud') {
      findings.push({
        ruleId: 'BLACKLIST_VERIFIED_FRAUD',
        severity: 'critical',
        pointsDeducted: PENALTY_BLACKLIST_VERIFIED_FRAUD,
        message: `Entity "${matchedBlacklist.target}" is flagged as Verified Fraud on the community transparency ledger (${matchedBlacklist.reportCount} confirmed reports).`,
      });
    } else {
      findings.push({
        ruleId: 'BLACKLIST_UNDER_REVIEW',
        severity: 'warn',
        pointsDeducted: PENALTY_BLACKLIST_UNDER_REVIEW,
        message: `Entity "${matchedBlacklist.target}" is currently Under Review following suspicious recruitment reports.`,
      });
    }
  }

  // 6. Community Ecosystem Risk Check (if not directly listed as Verified Fraud)
  if (!matchedBlacklist || matchedBlacklist.status !== 'Verified Fraud') {
    const emailRisk = targetEmail ? computeEcosystemRisk(targetEmail, context.fraudReports) : 0;
    const companyRisk = targetCompany ? computeEcosystemRisk(targetCompany, context.fraudReports) : 0;
    const maxRisk = Math.max(emailRisk, companyRisk);

    if (maxRisk > 0) {
      const riskDeduction = Math.min(Math.round(maxRisk * 0.15), MAX_ECOSYSTEM_RISK_PENALTY);
      if (riskDeduction > 0) {
        findings.push({
          ruleId: 'COMMUNITY_ECOSYSTEM_RISK',
          severity: 'warn',
          pointsDeducted: riskDeduction,
          message: `Ecosystem risk detected: Community reports indicate elevated suspicion score (${maxRisk}/100) for recruitment activity.`,
        });
      }
    }
  }

  // 7. Calculate Raw Deductions & Pre-Cap Score
  const rawDeductions = findings.reduce((sum, f) => sum + f.pointsDeducted, 0);
  let currentScore = Math.max(0, Math.min(100, INITIAL_SCORE - rawDeductions));

  // 8. Severity Caps & Floors
  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasHeavyDeduction = findings.some((f) => f.pointsDeducted >= HEAVY_DEDUCTION_THRESHOLD);

  if (hasCritical) {
    if (currentScore > SCORE_CAP_CRITICAL) {
      const capDeduction = currentScore - SCORE_CAP_CRITICAL;
      findings.push({
        ruleId: 'SEVERITY_CAP',
        severity: 'critical',
        pointsDeducted: capDeduction,
        message: `Trust score capped at ${SCORE_CAP_CRITICAL} due to critical severity security findings.`,
      });
      currentScore = SCORE_CAP_CRITICAL;
    }
  } else if (hasHeavyDeduction) {
    if (currentScore > SCORE_CAP_WARN_HEAVY) {
      const capDeduction = currentScore - SCORE_CAP_WARN_HEAVY;
      findings.push({
        ruleId: 'SEVERITY_CAP',
        severity: 'warn',
        pointsDeducted: capDeduction,
        message: `Trust score capped at ${SCORE_CAP_WARN_HEAVY} due to significant risk deductions (>= ${HEAVY_DEDUCTION_THRESHOLD} pts).`,
      });
      currentScore = SCORE_CAP_WARN_HEAVY;
    }
  }

  const finalDeductions = findings.reduce((sum, f) => sum + f.pointsDeducted, 0);
  const trustScore = Math.max(0, Math.min(100, INITIAL_SCORE - finalDeductions));

  // 9. Determine Verdict Band
  let verdict: Verdict = 'Likely Genuine';
  if (trustScore < CAUTION_THRESHOLD) {
    verdict = 'High Risk';
  } else if (trustScore < GENUINE_THRESHOLD) {
    verdict = 'Caution';
  }

  return {
    trustScore,
    verdict,
    findings,
  };
}

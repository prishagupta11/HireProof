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
import { extractMetadata } from './extractMetadata';
import { evaluateScamLanguage } from './scamLanguage';
import { isRecruiterListedByCompany, findCompanyDenial } from './companyRegistry';
import {
  computeWordShingles,
  computeJaccardSimilarity,
  describeOfferFieldDifferences,
  NEAR_DUPLICATE_THRESHOLD,
  PENALTY_NEAR_DUPLICATE,
} from './shingles';

// Scoring Weights and Penalties
export const INITIAL_SCORE = 100;
export const SCORE_DUPLICATE_CAP = 10;
export const PENALTY_EXACT_DUPLICATE = 90;
export const PENALTY_FREE_MAIL = 35;
export const PENALTY_LOOKALIKE_DOMAIN = 45;
export const PENALTY_DOMAIN_MISMATCH = 30;
export const PENALTY_DOMAIN_UNVERIFIABLE = 15;
export const PENALTY_COMPENSATION_OUTLIER = 20;
export const PENALTY_PER_MISSING_CLAUSE = 5;
export const MAX_CLAUSE_PENALTY = 25;
export const PENALTY_BLACKLIST_VERIFIED_FRAUD = 60;
export const PENALTY_BLACKLIST_UNDER_REVIEW = 25;
export const MAX_ECOSYSTEM_RISK_PENALTY = 15;
export const PENALTY_RECRUITER_EMAIL_MISSING = 10;
export const PENALTY_RECRUITER_EMAIL_INVALID = 30;
export const PENALTY_FIELD_EDITED = 15;
export const PENALTY_COMPANY_DENIED_ISSUANCE = 65;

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
  reference?: string;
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

  // 1b. Derive authoritative metadata from rawText to prevent edited-field bypasses
  const extracted = extractMetadata(input.rawText);

  const effectiveCompany = extracted.company || input.metadata.company;
  if (
    extracted.company &&
    input.metadata.company &&
    extracted.company.trim().toLowerCase() !== input.metadata.company.trim().toLowerCase()
  ) {
    findings.push({
      ruleId: 'FIELD_EDITED',
      severity: 'warn',
      pointsDeducted: PENALTY_FIELD_EDITED,
      message: `Edited field "company": letter has "${extracted.company}", form had "${input.metadata.company}". Verified using the letter's value.`,
    });
  }

  const effectiveRole = extracted.role || input.metadata.role;
  if (
    extracted.role &&
    input.metadata.role &&
    extracted.role.trim().toLowerCase() !== input.metadata.role.trim().toLowerCase()
  ) {
    findings.push({
      ruleId: 'FIELD_EDITED',
      severity: 'warn',
      pointsDeducted: PENALTY_FIELD_EDITED,
      message: `Edited field "role": letter has "${extracted.role}", form had "${input.metadata.role}". Verified using the letter's value.`,
    });
  }

  const effectiveCtc = extracted.baseCtcLpa !== null ? extracted.baseCtcLpa : input.metadata.baseCtcLpa;
  if (
    extracted.baseCtcLpa !== null &&
    input.metadata.baseCtcLpa !== null &&
    Math.abs(extracted.baseCtcLpa - input.metadata.baseCtcLpa) > 0.01
  ) {
    findings.push({
      ruleId: 'FIELD_EDITED',
      severity: 'warn',
      pointsDeducted: PENALTY_FIELD_EDITED,
      message: `Edited field "CTC": letter has "${extracted.baseCtcLpa} LPA", form had "${input.metadata.baseCtcLpa} LPA". Verified using the letter's value.`,
    });
  }

  const effectiveEmail = extracted.recruiterEmail || input.metadata.recruiterEmail;
  if (
    extracted.recruiterEmail &&
    input.metadata.recruiterEmail &&
    extracted.recruiterEmail.trim().toLowerCase() !== input.metadata.recruiterEmail.trim().toLowerCase()
  ) {
    findings.push({
      ruleId: 'FIELD_EDITED',
      severity: 'warn',
      pointsDeducted: PENALTY_FIELD_EDITED,
      message: `Edited field "sender email": letter has "${extracted.recruiterEmail}", form had "${input.metadata.recruiterEmail}". Verified using the letter's value.`,
    });
  }

  // 2. Domain & Email Heuristic Check (uses letter-derived values)
  const effectiveDomains = context.companyRegistry
    ? {
        ...context.officialDomains,
        ...Object.fromEntries(context.companyRegistry.map((c) => [c.company, c.officialDomains])),
      }
    : context.officialDomains;

  const domainFinding = evaluateRecruiterDomain(
    effectiveEmail,
    effectiveCompany,
    effectiveDomains
  );
  if (domainFinding) {
    findings.push(domainFinding);
  }

  // 2b. Company Registry Check (listed official recruiter email & issuance denial)
  if (context.companyRegistry && context.companyRegistry.length > 0) {
    const listedCompany = isRecruiterListedByCompany(
      context.companyRegistry,
      effectiveCompany,
      effectiveEmail
    );
    if (listedCompany) {
      findings.push({
        ruleId: 'RECRUITER_LISTED_BY_COMPANY',
        severity: 'info',
        pointsDeducted: 0,
        message: `Recruiter "${effectiveEmail}" is explicitly listed as an official recruiter by ${listedCompany.company}.`,
      });
    }

    const denial = findCompanyDenial(context.companyRegistry, input.reference, input.offerHash);
    if (denial) {
      findings.push({
        ruleId: 'COMPANY_DENIED_ISSUANCE',
        severity: 'critical',
        pointsDeducted: PENALTY_COMPANY_DENIED_ISSUANCE,
        message: `${denial.company} marked this offer as "We did not issue this": ${denial.reason}`,
      });
    }
  }

  // 3. Compensation Benchmark Outlier Check (uses letter-derived values & currency)
  const effectiveCurrency = extracted.currency || input.metadata.currency || null;
  const compFinding = evaluateCompensation(effectiveRole, effectiveCtc, effectiveCurrency);
  if (compFinding) {
    findings.push(compFinding);
  }

  // 3b. Scam-Language Rules (payment requests, messaging-only, no-interview, urgency)
  const scamFindings = evaluateScamLanguage(input.rawText);
  for (const sf of scamFindings) {
    findings.push(sf);
  }

  // 3c. Near-Duplicate 5-Word Shingle Jaccard Check (>= 0.9)
  if (input.rawText && input.rawText.trim().length > 0 && context.existingOffers?.length) {
    const inputShingles = computeWordShingles(input.rawText);
    if (inputShingles.length > 0) {
      let bestSim = 0;
      let bestMatch: (typeof context.existingOffers)[number] | null = null;
      for (const existing of context.existingOffers) {
        if (input.offerId && existing.id === input.offerId) continue;
        if (!existing.shingleHashes || existing.shingleHashes.length === 0) continue;
        const sim = computeJaccardSimilarity(inputShingles, existing.shingleHashes);
        if (sim >= NEAR_DUPLICATE_THRESHOLD && sim > bestSim) {
          bestSim = sim;
          bestMatch = existing;
        }
      }
      if (bestMatch) {
        const diffs = describeOfferFieldDifferences(
          {
            candidateName: extracted.candidateName,
            baseCtcLpa: effectiveCtc,
          },
          {
            candidateName: bestMatch.candidateName,
            reference: bestMatch.reference,
            baseCtcLpa: bestMatch.metadata.baseCtcLpa,
          }
        );
        const diffSuffix = diffs.length > 0 ? ` Differing fields: ${diffs.join(', ')}.` : '';
        findings.push({
          ruleId: 'NEAR_DUPLICATE',
          severity: 'warn',
          pointsDeducted: PENALTY_NEAR_DUPLICATE,
          message: `Near-duplicate offer wording detected (${Math.round(bestSim * 100)}% 5-word shingle similarity with ${bestMatch.reference || bestMatch.id}).${diffSuffix}`,
        });
      }
    }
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

  // 5. Blacklist / Threat Intelligence Check (uses letter-derived values)
  const targetEmail = effectiveEmail || '';
  const targetCompany = effectiveCompany || '';

  const emailBlacklist = isBlacklisted(targetEmail, context.blacklistEntries);
  const companyBlacklist = isBlacklisted(targetCompany, context.blacklistEntries);

  const matchedBlacklist = emailBlacklist.isListed
    ? emailBlacklist.entry
    : companyBlacklist.isListed
    ? companyBlacklist.entry
    : null;

  if (matchedBlacklist) {
    const isConfirmedFraud =
      matchedBlacklist.status === 'Verified Fraud' ||
      matchedBlacklist.status === 'Confirmed fraud';
    if (isConfirmedFraud) {
      findings.push({
        ruleId: 'BLACKLIST_VERIFIED_FRAUD',
        severity: 'critical',
        pointsDeducted: PENALTY_BLACKLIST_VERIFIED_FRAUD,
        message: `Entity "${matchedBlacklist.target}" is flagged as Confirmed fraud on the community transparency ledger (${matchedBlacklist.reportCount} reports).`,
      });
    } else {
      findings.push({
        ruleId: 'BLACKLIST_UNDER_REVIEW',
        severity: 'warn',
        pointsDeducted: PENALTY_BLACKLIST_UNDER_REVIEW,
        message: `Entity "${matchedBlacklist.target}" is currently ${matchedBlacklist.status} following suspicious recruitment reports.`,
      });
    }
  }

  // 6. Community Ecosystem Risk Check (if not directly listed as Confirmed fraud)
  if (
    !matchedBlacklist ||
    (matchedBlacklist.status !== 'Verified Fraud' &&
      matchedBlacklist.status !== 'Confirmed fraud')
  ) {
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

  const hasLookalike = findings.some((f) => f.ruleId === 'DOMAIN_LOOKALIKE');
  if (hasLookalike) {
    const domain = metadata.company
      ? `${metadata.company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`
      : 'google.com';
    return `Be careful: the sender's email domain imitates ${domain}.`;
  }

  const hasBlacklist = findings.some((f) => f.ruleId === 'BLACKLIST_VERIFIED_FRAUD');
  if (hasBlacklist) {
    return 'Be careful: this recruiter or organization is on our confirmed scam list.';
  }

  const hasFee = findings.some(
    (f) =>
      (f.ruleId === 'SEVERITY_CAP' && f.message.toLowerCase().includes('fee')) ||
      f.message.toLowerCase().includes('deposit')
  );
  if (hasFee) {
    return 'Be careful: this offer demands upfront payment, which legitimate employers never do.';
  }

  const hasMissingClauses = findings.some((f) => f.ruleId === 'MISSING_CONTRACT_CLAUSES');
  if (hasMissingClauses) {
    return 'This offer is missing three standard legal clauses.';
  }

  const hasFreemail = findings.some((f) => f.ruleId === 'DOMAIN_FREE_MAIL');
  if (hasFreemail) {
    return "Be careful: the recruiter used a personal email address instead of the company's verified domain.";
  }

  const hasMismatch = findings.some((f) => f.ruleId === 'DOMAIN_MISMATCH');
  if (hasMismatch) {
    return "Be careful: the recruiter's email domain does not match the company named in the offer.";
  }

  const hasOutlier = findings.some((f) => f.ruleId.startsWith('COMPENSATION_OUTLIER'));
  if (hasOutlier) {
    return 'The compensation offered is significantly outside normal industry benchmarks for this role.';
  }

  if (result.verdict === 'High Risk') {
    return 'This offer shows critical risk signals and appears to be fraudulent.';
  }

  if (result.verdict === 'Caution') {
    return 'This offer contains non-standard terms that require caution before signing.';
  }

  return 'No red flags found.';
}

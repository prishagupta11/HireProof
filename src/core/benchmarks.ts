/**
 * @file src/core/benchmarks.ts
 * Compensation benchmark table and statistical outlier evaluation.
 * Detects predatory low compensation and unrealistic high offers (>2.5x or <0.4x median).
 */

import type { CompensationBenchmark, CurrencyCode, Finding, OfferItem } from '../types';

export const MAX_COMPENSATION_MULTIPLIER = 2.5;
export const MIN_COMPENSATION_MULTIPLIER = 0.4;
export const COMPENSATION_OUTLIER_PENALTY = 20;
export const PENALTY_COMPENSATION_OUTLIER = 20;
export const MIN_BENCHMARK_CONTRIBUTORS = 5;
export const BENCHMARK_BAND_WIDTH_LPA = 2;

export interface KAnonymousBand {
  role: string;
  bandStartLpa: number;
  bandEndLpa: number;
  bandLabel: string;
  contributorCount: number;
}

/**
 * Aggregates consenting candidate compensation data into 2-LPA-wide bands,
 * exposing only groups that meet the k-anonymity threshold (>= 5 contributors).
 */
export function aggregateKAnonymousBenchmarks(
  offers: OfferItem[],
  minContributors = MIN_BENCHMARK_CONTRIBUTORS,
  bandWidthLpa = BENCHMARK_BAND_WIDTH_LPA
): KAnonymousBand[] {
  const groups = new Map<
    string,
    { role: string; bandStartLpa: number; bandEndLpa: number; contributors: Set<string> }
  >();

  for (const offer of offers) {
    const role = offer.metadata.role?.trim();
    const ctc = offer.metadata.baseCtcLpa;
    const currency = offer.metadata.currency;
    if (!role || ctc === null || ctc <= 0) continue;
    if (currency && currency !== 'INR') continue;
    if (!offer.consent.benchmarkOnly && !offer.consent.maskName) continue;

    const bandStart = Math.floor(ctc / bandWidthLpa) * bandWidthLpa;
    const bandEnd = bandStart + bandWidthLpa;
    const key = `${role.toLowerCase()}::${bandStart}`;

    let group = groups.get(key);
    if (!group) {
      group = { role, bandStartLpa: bandStart, bandEndLpa: bandEnd, contributors: new Set() };
      groups.set(key, group);
    }
    group.contributors.add(offer.ownerId || offer.id);
  }

  const results: KAnonymousBand[] = [];
  for (const g of groups.values()) {
    if (g.contributors.size >= minContributors) {
      results.push({
        role: g.role,
        bandStartLpa: g.bandStartLpa,
        bandEndLpa: g.bandEndLpa,
        bandLabel: `₹${g.bandStartLpa}–₹${g.bandEndLpa} LPA`,
        contributorCount: g.contributors.size,
      });
    }
  }

  return results;
}

export const BENCHMARKS: CompensationBenchmark[] = [
  { role: 'Software Engineer', minLpa: 6, medianLpa: 16, maxLpa: 35, sampleCount: 1420 },
  { role: 'Senior Software Engineer', minLpa: 18, medianLpa: 28, maxLpa: 55, sampleCount: 980 },
  { role: 'Staff Software Engineer', minLpa: 35, medianLpa: 55, maxLpa: 95, sampleCount: 310 },
  { role: 'Frontend Developer', minLpa: 5, medianLpa: 14, maxLpa: 30, sampleCount: 760 },
  { role: 'Backend Developer', minLpa: 6, medianLpa: 16, maxLpa: 35, sampleCount: 890 },
  { role: 'Full Stack Developer', minLpa: 6, medianLpa: 17, maxLpa: 36, sampleCount: 1100 },
  { role: 'Data Scientist', minLpa: 8, medianLpa: 20, maxLpa: 45, sampleCount: 620 },
  { role: 'Machine Learning Engineer', minLpa: 10, medianLpa: 24, maxLpa: 50, sampleCount: 450 },
  { role: 'DevOps Engineer', minLpa: 8, medianLpa: 18, maxLpa: 40, sampleCount: 520 },
  { role: 'Product Manager', minLpa: 12, medianLpa: 25, maxLpa: 50, sampleCount: 430 },
  { role: 'QA Engineer', minLpa: 4, medianLpa: 10, maxLpa: 22, sampleCount: 410 },
  { role: 'UI/UX Designer', minLpa: 5, medianLpa: 13, maxLpa: 28, sampleCount: 380 },
];

/**
 * Finds the closest matching role in the benchmark table.
 *
 * @param role - Target role name.
 * @returns Matched benchmark entry or null if unrecognized.
 */
export function findBenchmarkRole(role: string | null): CompensationBenchmark | null {
  if (!role) {
    return null;
  }
  const clean = role.toLowerCase().trim();

  // Exact match
  const exact = BENCHMARKS.find((b) => b.role.toLowerCase() === clean);
  if (exact) return exact;

  // Substring match
  const matched = BENCHMARKS.find((b) => {
    const bLower = b.role.toLowerCase();
    return clean.includes(bLower) || bLower.includes(clean);
  });

  return matched || null;
}

/**
 * Evaluates candidate base CTC against industry benchmarks.
 * Flags compensation exceeding 2.5x median or falling below 0.4x median.
 *
 * @param role - The offered position.
 * @param baseCtcLpa - Base compensation in LPA.
 * @returns Finding object with score impact.
 */
export function evaluateCompensation(
  role: string | null,
  baseCtcLpa: number | null,
  currency?: CurrencyCode | null
): Finding {
  if (currency && currency !== 'INR') {
    return {
      ruleId: 'COMPENSATION_BENCHMARK_UNAVAILABLE',
      severity: 'info',
      pointsDeducted: 0,
      message: `Salary benchmark unavailable for this currency (${currency}). Benchmarks currently cover INR compensation only.`,
    };
  }

  if (!role || baseCtcLpa === null || baseCtcLpa <= 0) {
    return {
      ruleId: 'COMPENSATION_UNSPECIFIED',
      severity: 'info',
      pointsDeducted: 0,
      message: 'Compensation or role not specified; compensation benchmark skipped.',
    };
  }

  const benchmark = findBenchmarkRole(role);
  if (!benchmark) {
    return {
      ruleId: 'COMPENSATION_NO_BENCHMARK',
      severity: 'info',
      pointsDeducted: 0,
      message: `No regional benchmark data available for role "${role}".`,
    };
  }

  const highThreshold = benchmark.medianLpa * MAX_COMPENSATION_MULTIPLIER;
  const lowThreshold = benchmark.medianLpa * MIN_COMPENSATION_MULTIPLIER;

  if (baseCtcLpa > highThreshold) {
    return {
      ruleId: 'COMPENSATION_OUTLIER_HIGH',
      severity: 'warn',
      pointsDeducted: COMPENSATION_OUTLIER_PENALTY,
      message: `Unrealistic compensation outlier: Offered ₹${baseCtcLpa} LPA is ${Math.round((baseCtcLpa / benchmark.medianLpa) * 10) / 10}x the industry median (₹${benchmark.medianLpa} LPA for ${benchmark.role}). Often associated with advance-fee employment scams.`,
    };
  }

  if (baseCtcLpa < lowThreshold) {
    return {
      ruleId: 'COMPENSATION_OUTLIER_LOW',
      severity: 'warn',
      pointsDeducted: COMPENSATION_OUTLIER_PENALTY,
      message: `Sub-standard compensation outlier: Offered ₹${baseCtcLpa} LPA is significantly below normal minimum for ${benchmark.role} (Median: ₹${benchmark.medianLpa} LPA).`,
    };
  }

  return {
    ruleId: 'COMPENSATION_NORMAL',
    severity: 'info',
    pointsDeducted: 0,
    message: `Compensation of ₹${baseCtcLpa} LPA is aligned with industry benchmarks (₹${benchmark.minLpa}-₹${benchmark.maxLpa} LPA, Median: ₹${benchmark.medianLpa} LPA).`,
  };
}

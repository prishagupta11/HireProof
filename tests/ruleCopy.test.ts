/**
 * @file tests/ruleCopy.test.ts
 * Unit tests for plain, formal copy mappings for all detection rules and verdicts.
 */

import { describe, it, expect } from 'vitest';
import { RULE_COPY, getRuleCopy, getVerdictDisplay } from '../src/core/ruleCopy';
import type { Verdict } from '../src/types';

describe('Rule Copy Mappings (src/core/ruleCopy.ts)', () => {
  const ALL_RULE_IDS = [
    'EXACT_DUPLICATE_HASH',
    'DOMAIN_OFFICIAL_MATCH',
    'DOMAIN_SUBDOMAIN_OFFICIAL',
    'DOMAIN_FREE_MAIL',
    'DOMAIN_LOOKALIKE',
    'DOMAIN_MISMATCH',
    'DOMAIN_MISSING',
    'DOMAIN_INVALID',
    'COMPENSATION_NORMAL',
    'COMPENSATION_OUTLIER_HIGH',
    'COMPENSATION_OUTLIER_LOW',
    'COMPENSATION_UNSPECIFIED',
    'COMPENSATION_NO_BENCHMARK',
    'ALL_CLAUSES_PRESENT',
    'MISSING_CONTRACT_CLAUSES',
    'BLACKLIST_VERIFIED_FRAUD',
    'BLACKLIST_UNDER_REVIEW',
    'COMMUNITY_ECOSYSTEM_RISK',
    'SEVERITY_CAP',
    'FIELD_EDITED',
    'SCAM_PAYMENT_REQUEST',
    'SCAM_MESSAGING_ONLY',
    'SCAM_NO_INTERVIEW',
    'SCAM_URGENCY',
    'DOMAIN_UNVERIFIABLE',
    'NEAR_DUPLICATE',
    'COMPENSATION_BENCHMARK_UNAVAILABLE',
  ];

  it('contains complete copy for every detection rule ID', () => {
    for (const ruleId of ALL_RULE_IDS) {
      const copy = RULE_COPY[ruleId];
      expect(copy, `Missing copy for rule: ${ruleId}`).toBeDefined();
      expect(copy.title.trim().length, `Empty title for ${ruleId}`).toBeGreaterThan(0);
      expect(copy.explanation.trim().length, `Empty explanation for ${ruleId}`).toBeGreaterThan(0);
      expect(copy.nextStep.trim().length, `Empty nextStep for ${ruleId}`).toBeGreaterThan(0);
    }
  });

  it('getRuleCopy returns specific copy for recognized rule and fallback for unknown rule', () => {
    const known = getRuleCopy('DOMAIN_LOOKALIKE');
    expect(known.title).toBe('Lookalike or spoofed email domain');

    const fallback = getRuleCopy('UNKNOWN_TEST_RULE');
    expect(fallback.title).toBe('Document observation');
    expect(fallback.explanation).toContain('observation was recorded');
    expect(fallback.nextStep).toContain('Review');
  });

  it('maps all verdicts to formal, respectful labels without emojis or hype', () => {
    const verdicts: Verdict[] = ['Likely Genuine', 'Caution', 'High Risk', 'Duplicate'];

    for (const v of verdicts) {
      const display = getVerdictDisplay(v);
      expect(display).toBeDefined();
      expect(display.label.trim().length).toBeGreaterThan(0);
      expect(display.description.trim().length).toBeGreaterThan(0);

      // Verify no emojis in labels
      expect(display.label).not.toMatch(/[\u{1F300}-\u{1F9FF}]/u);
      expect(display.label).not.toMatch(/[🛡️🏢🚩⚠️⚡✓]/);
    }

    expect(getVerdictDisplay('Likely Genuine').label).toBe('No red flags found');
    expect(getVerdictDisplay('Caution').label).toBe('Proceed with caution');
    expect(getVerdictDisplay('High Risk').label).toBe('High risk – do not share money or documents');
    expect(getVerdictDisplay('Duplicate').label).toBe('Already on file');
  });
});

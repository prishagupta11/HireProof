/**
 * @file tests/reference.test.ts
 * Unit tests for HireProof offer reference generation and validation.
 */

import { describe, it, expect } from 'vitest';
import { generateOfferReference, isValidOfferReference, REFERENCE_ALPHABET } from '../src/core/reference';

describe('Offer Reference Generation (src/core/reference.ts)', () => {
  it('generates references with exact HP-XXXX-XXXX format', () => {
    const ref = generateOfferReference();
    expect(ref).toMatch(/^HP-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(isValidOfferReference(ref)).toBe(true);
  });

  it('excludes ambiguous characters (0, O, 1, I)', () => {
    expect(REFERENCE_ALPHABET).not.toContain('0');
    expect(REFERENCE_ALPHABET).not.toContain('O');
    expect(REFERENCE_ALPHABET).not.toContain('1');
    expect(REFERENCE_ALPHABET).not.toContain('I');

    // Generate 500 references and verify none contain ambiguous characters
    for (let i = 0; i < 500; i++) {
      const ref = generateOfferReference();
      expect(ref).not.toMatch(/[0O1I]/);
    }
  });

  it('guarantees uniqueness across 1,000 generated references', () => {
    const set = new Set<string>();
    const count = 1000;
    for (let i = 0; i < count; i++) {
      const ref = generateOfferReference();
      expect(set.has(ref)).toBe(false);
      set.add(ref);
    }
    expect(set.size).toBe(count);
  });

  it('validates valid and invalid reference codes correctly', () => {
    expect(isValidOfferReference('HP-7K2M-9P4W')).toBe(true);
    expect(isValidOfferReference('HP-AAAA-BBBB')).toBe(true);

    // Invalid prefix
    expect(isValidOfferReference('OT-7K2M-9P4W')).toBe(false);
    expect(isValidOfferReference('7K2M-9P4W')).toBe(false);

    // Ambiguous characters
    expect(isValidOfferReference('HP-0AAA-BBBB')).toBe(false);
    expect(isValidOfferReference('HP-OAAA-BBBB')).toBe(false);
    expect(isValidOfferReference('HP-1AAA-BBBB')).toBe(false);
    expect(isValidOfferReference('HP-IAAA-BBBB')).toBe(false);

    // Invalid length or structure
    expect(isValidOfferReference('HP-7K2-9P4W')).toBe(false);
    expect(isValidOfferReference('HP-7K2M-9P4')).toBe(false);
    expect(isValidOfferReference('')).toBe(false);
  });
});

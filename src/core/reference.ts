/**
 * @file src/core/reference.ts
 * Generates human-friendly, unambiguous offer reference codes (HP-XXXX-XXXX).
 * Excludes easily confused characters: 0, O, 1, I.
 */

// 32-character base32-like alphabet excluding 0, O, 1, I
export const REFERENCE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const REFERENCE_PREFIX = 'HP';
export const REFERENCE_SEGMENT_LENGTH = 4;
export const REFERENCE_REGEX = /^HP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

/**
 * Generates a random, unambiguous human-readable offer reference (e.g. HP-7K9A-4M2P).
 *
 * @returns Offer reference formatted as HP-XXXX-XXXX.
 */
export function generateOfferReference(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let seg1 = '';
  for (let i = 0; i < 4; i++) {
    seg1 += REFERENCE_ALPHABET[bytes[i] % REFERENCE_ALPHABET.length];
  }

  let seg2 = '';
  for (let i = 4; i < 8; i++) {
    seg2 += REFERENCE_ALPHABET[bytes[i] % REFERENCE_ALPHABET.length];
  }

  return `${REFERENCE_PREFIX}-${seg1}-${seg2}`;
}

/**
 * Validates whether a given string is a valid HireProof offer reference.
 *
 * @param ref - The reference string to test.
 * @returns True if valid, false otherwise.
 */
export function isValidOfferReference(ref: string): boolean {
  if (!ref || typeof ref !== 'string') return false;
  return REFERENCE_REGEX.test(ref.trim().toUpperCase());
}

/**
 * @file src/core/hash.ts
 * Cryptographic hashing and text normalization functions for OfferTrust.
 * Employs Web Crypto SHA-256 for deterministic offer fingerprinting.
 */

const HASH_ALGORITHM = 'SHA-256';
const MULTIPLE_NEWLINES_REGEX = /\n{3,}/g;
const HORIZONTAL_WHITESPACE_REGEX = /[^\S\r\n]+/g;
const WINDOWS_NEWLINES_REGEX = /\r\n/g;
const MAC_NEWLINES_REGEX = /\r/g;

/**
 * Normalizes offer letter text so cosmetic changes (trailing spaces, line endings,
 * excessive line feeds) produce identical cryptographic hashes.
 *
 * @param text - The raw offer letter content.
 * @returns Cleaned, standardized offer string.
 */
export function normalizeOfferText(text: string): string {
  if (!text) {
    return '';
  }

  return text
    .replace(WINDOWS_NEWLINES_REGEX, '\n')
    .replace(MAC_NEWLINES_REGEX, '\n')
    .split('\n')
    .map((line) => line.replace(HORIZONTAL_WHITESPACE_REGEX, ' ').trim())
    .join('\n')
    .replace(MULTIPLE_NEWLINES_REGEX, '\n\n')
    .trim();
}

/**
 * Computes the SHA-256 hex digest of a string or raw ArrayBuffer.
 * For text input, caller should pass normalized text if cosmetic invariance is desired.
 *
 * @param input - UTF-8 string or binary ArrayBuffer.
 * @returns 64-character lowercase hexadecimal hash.
 */
export async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  const hashBuffer = await crypto.subtle.digest(HASH_ALGORITHM, data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

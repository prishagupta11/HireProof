/**
 * @file src/core/shingles.ts
 * Word-shingle (5-word) Jaccard similarity and compact cryptographic shingle
 * fingerprinting for near-duplicate offer detection without storing raw text.
 */

export const SHINGLE_WORD_COUNT = 5;
export const NEAR_DUPLICATE_THRESHOLD = 0.9;
export const PENALTY_NEAR_DUPLICATE = 25;

/**
 * Deterministic 32-bit FNV-1a hash returning an 8-character hex string.
 * Stores zero readable text while enabling fast Jaccard set comparisons.
 */
function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Computes deduplicated, sorted 5-word shingle hashes for normalized offer text.
 *
 * @param text - Raw offer letter text.
 * @param k - Shingle window size in words (defaults to 5).
 * @returns Array of compact 8-character hex shingle hashes.
 */
export function computeWordShingles(text: string, k = SHINGLE_WORD_COUNT): string[] {
  if (!text || typeof text !== 'string') {
    return [];
  }

  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length < k) {
    return words.length > 0 ? [fnv1a32Hex(words.join(' '))] : [];
  }

  const shingleSet = new Set<string>();
  for (let i = 0; i <= words.length - k; i++) {
    const shingle = words.slice(i, i + k).join(' ');
    shingleSet.add(fnv1a32Hex(shingle));
  }

  return Array.from(shingleSet).sort();
}

/**
 * Computes Jaccard similarity `|A ∩ B| / |A ∪ B|` between two shingle hash arrays.
 *
 * @param a - First shingle hash array.
 * @param b - Second shingle hash array.
 * @returns Similarity score in [0, 1].
 */
export function computeJaccardSimilarity(a: string[], b: string[]): number {
  if (!a || !b || a.length === 0 || b.length === 0) {
    return 0;
  }

  const setA = new Set(a);
  const setB = new Set(b);

  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) {
      intersection++;
    }
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Identifies which key fields differ between a newly checked offer and a stored offer.
 */
export function describeOfferFieldDifferences(
  current: {
    candidateName?: string | null;
    reference?: string | null;
    baseCtcLpa?: number | null;
  },
  stored: {
    candidateName?: string | null;
    reference?: string | null;
    baseCtcLpa?: number | null;
  }
): string[] {
  const diffs: string[] = [];

  const curName = current.candidateName?.trim().toLowerCase();
  const oldName = stored.candidateName?.trim().toLowerCase();
  if (curName && oldName && curName !== oldName) {
    diffs.push('name');
  }

  const curRef = current.reference?.trim().toLowerCase();
  const oldRef = stored.reference?.trim().toLowerCase();
  if (curRef && oldRef && curRef !== oldRef) {
    diffs.push('reference');
  }

  if (
    current.baseCtcLpa !== null &&
    current.baseCtcLpa !== undefined &&
    stored.baseCtcLpa !== null &&
    stored.baseCtcLpa !== undefined &&
    Math.abs(current.baseCtcLpa - stored.baseCtcLpa) > 0.01
  ) {
    diffs.push('amount');
  }

  return diffs;
}

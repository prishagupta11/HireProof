/**
 * @file src/core/consent.ts
 * Granular candidate consent enforcement and expiring verification link management.
 * Implements strict whitelist data projections so PII and raw texts never leak.
 */

import type { ConsentSettings, ExpiringLink, OfferItem, SharedOfferView } from '../types';

export const DEFAULT_CONSENT_SETTINGS: ConsentSettings = {
  maskName: true,
  maskJoiningDate: false,
  benchmarkOnly: false,
  expiringLink: false,
  linkTtlHours: 48,
};

const TOKEN_BYTE_LENGTH = 16;
const MS_PER_HOUR = 3600 * 1000;

/**
 * Builds a strict whitelist projection of an offer based on the candidate's consent configuration.
 * Never leaks raw offer text, recruiter contact details, or withheld identifiers.
 *
 * @param offer - The stored offer record.
 * @param consent - The granular consent settings.
 * @returns Sanitized SharedOfferView safe for external sharing.
 */
export function buildSharedView(offer: OfferItem, consent: ConsentSettings): SharedOfferView {
  const candidateName = consent.maskName ? 'Candidate (hidden)' : offer.candidateName;
  const joiningDate = consent.maskJoiningDate ? null : offer.metadata.issueDate;

  if (consent.benchmarkOnly) {
    // Benchmark-only mode: Strip all company-identifying details
    const role = offer.metadata.role || 'Professional Role';
    const ctc = offer.metadata.baseCtcLpa;
    const bandLow = ctc ? Math.floor(ctc * 0.9) : 15;
    const bandHigh = ctc ? Math.ceil(ctc * 1.1) : 20;

    return {
      offerId: offer.id,
      company: null,
      role,
      compensationDisplay: `₹${bandLow} - ₹${bandHigh} LPA (Anonymized Band)`,
      candidateName: null,
      joiningDate: null,
      verificationStatus: offer.verificationResult.verdict,
      trustScore: offer.verificationResult.trustScore,
      isBenchmarkOnly: true,
    };
  }

  const ctc = offer.metadata.baseCtcLpa;
  const compensationDisplay = ctc !== null ? `₹${ctc} LPA` : 'Not specified';

  return {
    offerId: offer.id,
    company: offer.metadata.company,
    role: offer.metadata.role,
    compensationDisplay,
    candidateName,
    joiningDate,
    verificationStatus: offer.verificationResult.verdict,
    trustScore: offer.verificationResult.trustScore,
    isBenchmarkOnly: false,
  };
}

/**
 * Generates an expiring cryptographically secure verification link token.
 *
 * @param offerId - Target offer ID.
 * @param ttlHours - Time-to-live duration in hours.
 * @param now - Current timestamp in milliseconds (defaults to Date.now()).
 * @returns ExpiringLink record with token and expiration date.
 */
export async function createExpiringLink(
  offerId: string,
  ttlHours: number,
  now = Date.now()
): Promise<ExpiringLink> {
  const randomBytes = new Uint8Array(TOKEN_BYTE_LENGTH);
  crypto.getRandomValues(randomBytes);
  const token = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const expiresAt = new Date(now + ttlHours * MS_PER_HOUR).toISOString();

  return {
    id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    offerId,
    token,
    createdAt: new Date(now).toISOString(),
    expiresAt,
  };
}

/**
 * Resolves an expiring link token against active links and returns the shared view.
 * Denies access if the link has expired or the token is unknown.
 *
 * @param token - Hex verification token.
 * @param links - Array of active expiring links.
 * @param offers - Array of offers in the store.
 * @param now - Current timestamp in milliseconds (defaults to Date.now()).
 * @returns Resolution status with shared view or rejection reason.
 */
export function resolveLink(
  token: string,
  links: ExpiringLink[],
  offers: OfferItem[],
  now = Date.now()
): { valid: boolean; reason?: string; view?: SharedOfferView } {
  if (!token) {
    return { valid: false, reason: 'Verification token is required.' };
  }

  const link = links.find((l) => l.token.toLowerCase() === token.toLowerCase());
  if (!link) {
    return { valid: false, reason: 'Invalid or unknown verification token.' };
  }

  const expiryTime = new Date(link.expiresAt).getTime();
  if (expiryTime <= now) {
    return { valid: false, reason: 'Verification link has expired.' };
  }

  const offer = offers.find((o) => o.id === link.offerId);
  if (!offer) {
    return { valid: false, reason: 'Referenced offer record could not be found.' };
  }

  const view = buildSharedView(offer, offer.consent);
  view.expiresAt = link.expiresAt;

  return {
    valid: true,
    view,
  };
}

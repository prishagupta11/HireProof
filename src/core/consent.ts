/**
 * @file src/core/consent.ts
 * Granular candidate consent enforcement and expiring verification link management.
 * Implements strict whitelist data projections so PII and raw texts never leak.
 * Supports cross-browser base64url hash-based shareable demo links.
 */

import type { ConsentSettings, ExpiringLink, OfferItem, SharedOfferView } from '../types';
import { resolveCandidateName } from './extractMetadata';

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
  const joiningDate = consent.maskJoiningDate ? null : (offer.metadata.joiningDate ?? null);
  const issueDate = offer.metadata.issueDate ?? null;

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
      issueDate: null,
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
    issueDate,
    verificationStatus: offer.verificationResult.verdict,
    trustScore: offer.verificationResult.trustScore,
    isBenchmarkOnly: false,
  };
}

/**
 * Encodes an object into a URL-safe base64 string.
 */
export function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Decodes a URL-safe base64 string back into text.
 */
export function fromBase64Url(base64url: string): string {
  let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export interface CrossBrowserPayload {
  offerId: string;
  sharedView: SharedOfferView;
  expiresAt: string;
}

/**
 * Encodes offer shared view and expiration into a cross-browser shareable payload.
 * Supports passing either an object or individual arguments.
 */
export function encodeCrossBrowserPayload(
  payloadOrOfferId: CrossBrowserPayload | string,
  sharedView?: SharedOfferView,
  expiresAt?: string
): string {
  if (typeof payloadOrOfferId === 'string') {
    return toBase64Url(
      JSON.stringify({
        offerId: payloadOrOfferId,
        sharedView: sharedView!,
        expiresAt: expiresAt!,
      })
    );
  }
  return toBase64Url(JSON.stringify(payloadOrOfferId));
}

/**
 * Decodes a cross-browser shareable payload.
 */
export function decodeCrossBrowserPayload(base64url: string): CrossBrowserPayload | null {
  try {
    const jsonStr = fromBase64Url(base64url);
    const parsed = JSON.parse(jsonStr) as CrossBrowserPayload;
    if (parsed && parsed.offerId && parsed.sharedView && parsed.expiresAt) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves a verification payload from URL hash (#verify=<base64url>).
 * Works across browsers without requiring local store synchronization.
 */
export function resolveHashPayload(
  hashString: string,
  now = Date.now()
): { valid: boolean; reason?: string; view?: SharedOfferView; isDemoLink?: boolean } {
  if (!hashString) {
    return { valid: false, reason: 'No verification hash provided.' };
  }

  const cleanHash = hashString.startsWith('#') ? hashString.slice(1) : hashString;
  const params = new URLSearchParams(cleanHash);
  const encoded = params.get('verify') || cleanHash;

  const payload = decodeCrossBrowserPayload(encoded);
  if (!payload) {
    return { valid: false, reason: 'Invalid verification link format.' };
  }

  const expiryTime = new Date(payload.expiresAt).getTime();
  if (expiryTime <= now) {
    return { valid: false, reason: 'Verification link has expired.' };
  }

  const view = { ...payload.sharedView, expiresAt: payload.expiresAt };
  return {
    valid: true,
    view,
    isDemoLink: true,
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

  if (link.revoked) {
    return { valid: false, reason: 'This verification link has been revoked by the owner.' };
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

/**
 * Marks an expiring link record as revoked by its owner.
 */
export function revokeExpiringLink(
  linkId: string,
  links: ExpiringLink[],
  now = Date.now()
): ExpiringLink[] {
  const revokedAt = new Date(now).toISOString();
  return links.map((l) =>
    l.id === linkId ? { ...l, revoked: true, revokedAt } : l
  );
}

/**
 * Filters an OfferItem through the candidate's consent configuration,
 * resolving the candidate display name only when name masking and benchmark-only
 * mode are disabled.
 */
export function filterOfferForSharing(
  offer: OfferItem,
  consent: ConsentSettings,
  userDisplayName?: string | null
): SharedOfferView {
  const baseView = buildSharedView(offer, consent);

  if (baseView.isBenchmarkOnly || consent.maskName || baseView.candidateName === null) {
    return baseView;
  }

  return {
    ...baseView,
    candidateName: resolveCandidateName(
      offer.metadata?.candidateName || baseView.candidateName,
      userDisplayName
    ),
  };
}

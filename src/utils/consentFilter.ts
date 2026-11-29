/**
 * @file src/utils/consentFilter.ts
 * Granular candidate consent filtering, PII redaction, and display name resolution.
 * Ensures raw offer text, recruiter emails, and masked fields are never leaked.
 */

import type { ConsentSettings, OfferItem, SharedOfferView } from '../types';
import {
  DEFAULT_CONSENT_SETTINGS,
  buildSharedView,
  createExpiringLink,
  resolveLink,
  encodeCrossBrowserPayload,
  resolveHashPayload,
} from '../core/consent';
import { resolveCandidateName } from '../core/extractMetadata';

/**
 * Filters an `OfferItem` through the candidate's consent configuration,
 * resolving the candidate display name only when name masking and benchmark-only
 * mode are disabled.
 *
 * @param offer - Stored offer record.
 * @param consent - Candidate's granular consent settings.
 * @param userDisplayName - Optional logged-in user displayName fallback.
 * @returns Sanitized `SharedOfferView` safe for external sharing.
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

export {
  DEFAULT_CONSENT_SETTINGS,
  buildSharedView,
  createExpiringLink,
  resolveLink,
  encodeCrossBrowserPayload,
  resolveHashPayload,
  resolveCandidateName,
};

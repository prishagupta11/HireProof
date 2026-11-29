import { describe, it, expect } from 'vitest';
import {
  buildSharedView,
  createExpiringLink,
  resolveLink,
  encodeCrossBrowserPayload,
  resolveHashPayload,
} from '../src/core/consent';
import type { OfferItem, ConsentSettings } from '../src/types';
import { INITIAL_OFFERS } from '../src/data/seed';

describe('Candidate Consent & Expiring Links', () => {
  const baseOffer: OfferItem = INITIAL_OFFERS[0]; // Google Genuine offer

  it('masks candidate name when maskName is true and retains it when false', () => {
    const maskedConsent: ConsentSettings = {
      maskName: true,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    };
    const unmaskedConsent: ConsentSettings = {
      ...maskedConsent,
      maskName: false,
    };

    const view1 = buildSharedView(baseOffer, maskedConsent);
    expect(view1.candidateName).toBe('Candidate (hidden)');

    const view2 = buildSharedView(baseOffer, unmaskedConsent);
    expect(view2.candidateName).toBe(baseOffer.candidateName);
  });

  it('masks joining date when maskJoiningDate is true without affecting issueDate', () => {
    const maskedDateConsent: ConsentSettings = {
      maskName: false,
      maskJoiningDate: true,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    };

    const view = buildSharedView(baseOffer, maskedDateConsent);
    expect(view.joiningDate).toBeNull();
    // issueDate must remain unaffected
    expect(view.issueDate).toBe(baseOffer.metadata.issueDate);
  });

  it('regression: cross-browser link encodeCrossBrowserPayload & resolveHashPayload works before expiry and fails after', () => {
    const now = 1774000000000;
    const expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
    const sharedView = buildSharedView(baseOffer, baseOffer.consent);

    const payloadStr = encodeCrossBrowserPayload(baseOffer.id, sharedView, expiresAt);
    const hash = `#verify=${payloadStr}`;

    // Before expiry: resolves successfully
    const validRes = resolveHashPayload(hash, now + 1000);
    expect(validRes.valid).toBe(true);
    expect(validRes.view).toBeDefined();
    expect(validRes.view?.offerId).toBe(baseOffer.id);

    // After expiry: denied
    const expiredRes = resolveHashPayload(hash, now + 25 * 3600 * 1000);
    expect(expiredRes.valid).toBe(false);
    expect(expiredRes.reason).toContain('expired');
  });

  it('exposes only role and compensation band in benchmarkOnly mode and withholds company', () => {
    const benchmarkConsent: ConsentSettings = {
      maskName: false,
      maskJoiningDate: false,
      benchmarkOnly: true,
      expiringLink: false,
      linkTtlHours: 48,
    };

    const view = buildSharedView(baseOffer, benchmarkConsent);
    expect(view.company).toBeNull();
    expect(view.candidateName).toBeNull();
    expect(view.isBenchmarkOnly).toBe(true);
    expect(view.compensationDisplay).toContain('LPA (Anonymized Band)');
  });

  it('never leaks recruiter email or raw offer letter text in shared view', () => {
    const normalConsent: ConsentSettings = {
      maskName: false,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    };

    const view = buildSharedView(baseOffer, normalConsent);
    const viewObj = view as unknown as Record<string, unknown>;

    expect(viewObj.rawText).toBeUndefined();
    expect(viewObj.recruiterEmail).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain('recruitment@google.com');
  });

  it('generates unique cryptographic 128-bit hex tokens', async () => {
    const link1 = await createExpiringLink(baseOffer.id, 24);
    const link2 = await createExpiringLink(baseOffer.id, 24);

    expect(link1.token).toHaveLength(32);
    expect(link2.token).toHaveLength(32);
    expect(link1.token).not.toBe(link2.token);
  });

  it('resolves active unexpired link successfully', async () => {
    const now = 1774000000000;
    const link = await createExpiringLink(baseOffer.id, 24, now);

    const result = resolveLink(link.token, [link], [baseOffer], now + 1000);
    expect(result.valid).toBe(true);
    expect(result.view).toBeDefined();
    expect(result.view?.offerId).toBe(baseOffer.id);
  });

  it('denies resolution when link has expired', async () => {
    const now = 1774000000000;
    const ttlHours = 24;
    const link = await createExpiringLink(baseOffer.id, ttlHours, now);

    // Query 25 hours later
    const futureTime = now + 25 * 3600 * 1000;
    const result = resolveLink(link.token, [link], [baseOffer], futureTime);

    expect(result.valid).toBe(false);
    expect(result.reason).toContain('expired');
  });

  it('denies unknown or invalid token', () => {
    const result = resolveLink('nonexistent-token-xyz', [], [baseOffer]);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Invalid or unknown');
  });
});

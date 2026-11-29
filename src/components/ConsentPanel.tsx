/**
 * @file src/components/ConsentPanel.tsx
 * Candidate privacy consent controls and live external viewer preview.
 * Enables masking of PII, anonymized salary benchmarks, and expiring link creation.
 */

import React, { useState, useMemo, useCallback } from 'react';
import type { ConsentSettings, ExpiringLink, OfferItem } from '../types';
import { buildSharedView, encodeCrossBrowserPayload } from '../core/consent';
import { TrustBadge } from './TrustBadge';

interface ConsentPanelProps {
  offer: OfferItem;
  onUpdateConsent: (offerId: string, consent: ConsentSettings) => void;
  onCreateLink: (offerId: string, ttlHours: number) => Promise<ExpiringLink>;
}

export const ConsentPanel: React.FC<ConsentPanelProps> = ({
  offer,
  onUpdateConsent,
  onCreateLink,
}) => {
  const [ttlHours, setTtlHours] = useState<number>(offer.consent.linkTtlHours || 48);
  const [createdLink, setCreatedLink] = useState<ExpiringLink | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [consentSavedNotice, setConsentSavedNotice] = useState<boolean>(false);

  const sharedView = useMemo(() => {
    return buildSharedView(offer, offer.consent);
  }, [offer]);

  const handleToggle = useCallback(
    (key: keyof ConsentSettings) => {
      const updated: ConsentSettings = {
        ...offer.consent,
        [key]: !offer.consent[key],
      };
      onUpdateConsent(offer.id, updated);
      setConsentSavedNotice(true);
      setTimeout(() => setConsentSavedNotice(false), 2000);
    },
    [offer, onUpdateConsent]
  );

  const handleCreateLink = async () => {
    try {
      setIsGenerating(true);
      const link = await onCreateLink(offer.id, ttlHours);
      setCreatedLink(link);
      setCopied(false);
    } finally {
      setIsGenerating(false);
    }
  };

  const copyLinkUrl = () => {
    if (!createdLink) return;
    const hashPayload = encodeCrossBrowserPayload(offer.id, sharedView, createdLink.expiresAt);
    const url = `${window.location.origin}${window.location.pathname}?verify_token=${createdLink.token}#verify=${hashPayload}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  };

  return (
    <section className="consent-panel-container" aria-labelledby="consent-settings-heading">
      <div className="section-header">
        <h3 id="consent-settings-heading">🔒 Granular Privacy Consent &amp; Secure Sharing</h3>
        <p className="section-subtext">
          Control exactly what third-party employers, verifiers, and peers can see. All external views
          enforce zero-leak whitelist data projections.
        </p>
        {consentSavedNotice && (
          <div className="alert alert-success" role="status" aria-live="polite">
            Consent saved
          </div>
        )}
      </div>

      <div className="consent-grid">
        {/* Consent Switches */}
        <div className="consent-controls">
          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-mask-name">
              <span className="switch-title">Mask Candidate Name</span>
              <span className="switch-description">
                Hides your legal name; external viewers see &quot;Candidate (hidden)&quot;.
              </span>
            </label>
            <input
              id="toggle-mask-name"
              type="checkbox"
              role="switch"
              aria-checked={offer.consent.maskName}
              checked={offer.consent.maskName}
              onChange={() => handleToggle('maskName')}
            />
          </div>

          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-mask-date">
              <span className="switch-title">Mask Joining Date</span>
              <span className="switch-description">
                Withholds specific reporting timelines to prevent current employer notice detection.
              </span>
            </label>
            <input
              id="toggle-mask-date"
              type="checkbox"
              role="switch"
              aria-checked={offer.consent.maskJoiningDate}
              checked={offer.consent.maskJoiningDate}
              onChange={() => handleToggle('maskJoiningDate')}
            />
          </div>

          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-benchmark-only">
              <span className="switch-title">Share Compensation Benchmark Only</span>
              <span className="switch-description">
                Redacts employer identity completely; displays only role and compensation band (e.g. ₹18-20 LPA) for peer negotiation.
              </span>
            </label>
            <input
              id="toggle-benchmark-only"
              type="checkbox"
              role="switch"
              aria-checked={offer.consent.benchmarkOnly}
              checked={offer.consent.benchmarkOnly}
              onChange={() => handleToggle('benchmarkOnly')}
            />
          </div>

          {/* Expiring Link Generator */}
          <div className="expiring-link-section">
            <h4>Generate Expiring Verification Link</h4>
            <div className="link-generator-row">
              <label htmlFor="ttl-select" className="visually-hidden">
                Link Expiration Duration
              </label>
              <select
                id="ttl-select"
                value={ttlHours}
                onChange={(e) => setTtlHours(Number(e.target.value))}
                className="ttl-select"
              >
                <option value={24}>Valid for 24 Hours</option>
                <option value={48}>Valid for 48 Hours</option>
                <option value={72}>Valid for 72 Hours</option>
                <option value={168}>Valid for 7 Days</option>
              </select>

              <button
                type="button"
                className="btn-primary"
                onClick={handleCreateLink}
                disabled={isGenerating}
              >
                {isGenerating ? 'Generating...' : '⚡ Generate Token Link'}
              </button>
            </div>

            {createdLink && (
              <div className="generated-link-box" aria-live="polite">
                <div className="link-token-row">
                  <code className="token-code">{createdLink.token}</code>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={copyLinkUrl}
                    aria-label="Copy verification link URL to clipboard"
                  >
                    {copied ? '✓ Copied!' : 'Copy Link'}
                  </button>
                </div>
                <p className="link-expiry-notice">
                  Expires:{' '}
                  <strong>{new Date(createdLink.expiresAt).toLocaleString()}</strong>. Non-renewable once expired.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Live Shared View Preview */}
        <div className="consent-preview-card" aria-label="Live Preview of Shared Offer View">
          <div className="preview-header">
            <h4>👁️ Live Preview: What External Parties Will See</h4>
            <span className="preview-tag">Protected Whitelist Projection</span>
          </div>

          <div className="preview-body">
            <div className="preview-field">
              <span className="field-label">Candidate Name:</span>
              <span className="field-val">
                {sharedView.candidateName || <em className="text-muted">[Hidden / Anonymized]</em>}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Company:</span>
              <span className="field-val">
                {sharedView.isBenchmarkOnly ? (
                  <span className="badge-withheld">[Withheld - Benchmark Mode]</span>
                ) : (
                  sharedView.company || 'Unknown'
                )}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Role:</span>
              <span className="field-val">{sharedView.role || 'Unspecified'}</span>
            </div>

            <div className="preview-field">
              <span className="field-label">Compensation:</span>
              <span className="field-val">
                <strong>{sharedView.compensationDisplay}</strong>
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Joining Date:</span>
              <span className="field-val">
                {sharedView.joiningDate || <em className="text-muted">[Withheld]</em>}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Verification Status:</span>
              <span className="field-val">
                <TrustBadge status={sharedView.verificationStatus} size="small" />
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Trust Score:</span>
              <span className="field-val">
                <strong>{sharedView.trustScore} / 100</strong>
              </span>
            </div>

            <div className="preview-safety-guarantee">
              <span className="safety-icon" aria-hidden="true">
                🛡️
              </span>
              <span>
                <strong>Privacy Guarantee:</strong> Raw letter text and recruiter email addresses are
                permanently excluded from this shared view.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

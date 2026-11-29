/**
 * @file src/components/ConsentPanel.tsx
 * Candidate privacy consent settings and live external viewer preview.
 * Provides plain-language toggles to mask personal details, benchmark ranges, and create expiring links.
 */

import React, { useState, useMemo, useCallback } from 'react';
import type { ConsentSettings, ExpiringLink, OfferItem } from '../types';
import { buildSharedView, encodeCrossBrowserPayload } from '../core/consent';
import { resolveCandidateName } from '../core/extractMetadata';
import { TrustBadge } from './TrustBadge';
import { LockIcon, ShieldIcon, CopyIcon, CheckIcon } from './Icons';

interface ConsentPanelProps {
  offer: OfferItem;
  userDisplayName?: string | null;
  onUpdateConsent: (offerId: string, consent: ConsentSettings) => void;
  onCreateLink: (offerId: string, ttlHours: number) => Promise<ExpiringLink>;
}

export const ConsentPanel: React.FC<ConsentPanelProps> = ({
  offer,
  userDisplayName = null,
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

  const fullShareUrl = useMemo(() => {
    if (!createdLink) return '';
    const hashPayload = encodeCrossBrowserPayload(offer.id, sharedView, createdLink.expiresAt);
    return `${window.location.origin}${window.location.pathname}?verify_token=${createdLink.token}#verify=${hashPayload}`;
  }, [createdLink, offer.id, sharedView]);

  const copyLinkUrl = () => {
    if (!fullShareUrl) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(fullShareUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  };

  return (
    <section className="consent-panel-container" aria-labelledby="consent-settings-heading">
      <div className="section-header">
        <div className="section-title-with-icon">
          <LockIcon size={20} />
          <h3 id="consent-settings-heading">Privacy and sharing controls</h3>
        </div>
        <p className="section-subtext">
          Control what details are shared with verifiers or colleagues. Your raw letter text and recruiter email are never shared.
        </p>
        {consentSavedNotice && (
          <div className="alert alert-success" role="status" aria-live="polite">
            <CheckIcon size={16} />
            <span>Consent saved</span>
          </div>
        )}
      </div>

      <div className="consent-grid">
        {/* Consent Switches */}
        <div className="consent-controls">
          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-mask-name">
              <span className="switch-title">Hide candidate name</span>
              <span className="switch-description">
                Displays your name as &quot;Candidate (hidden)&quot; to keep your identity confidential.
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
              <span className="switch-title">Hide joining date</span>
              <span className="switch-description">
                Withholds your reporting date to protect your current employer notice timeline.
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
              <span className="switch-title">Share compensation benchmark only</span>
              <span className="switch-description">
                Hides the company name completely, showing only the job title and salary range.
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
            <h4>Create an expiring link</h4>
            <p className="field-hint">
              Generate a secure link that allows someone to verify this offer without an account.
            </p>
            <div className="link-generator-row">
              <label htmlFor="ttl-select" className="visually-hidden">
                Link expiration duration
              </label>
              <select
                id="ttl-select"
                value={ttlHours}
                onChange={(e) => setTtlHours(Number(e.target.value))}
                className="ttl-select"
              >
                <option value={24}>Expires in 24 hours</option>
                <option value={48}>Expires in 48 hours</option>
                <option value={72}>Expires in 3 days</option>
                <option value={168}>Expires in 7 days</option>
              </select>

              <button
                type="button"
                className="btn-primary"
                onClick={handleCreateLink}
                disabled={isGenerating}
              >
                {isGenerating ? 'Generating...' : 'Create link'}
              </button>
            </div>

            {createdLink && (
              <div className="generated-link-box" aria-live="polite">
                <label htmlFor="share-url-input" className="link-box-label">Shareable verification link</label>
                <div className="link-token-row">
                  <input
                    id="share-url-input"
                    type="text"
                    readOnly
                    value={fullShareUrl}
                    className="share-url-input"
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={copyLinkUrl}
                    aria-label="Copy verification link URL to clipboard"
                  >
                    {copied ? (
                      <>
                        <CheckIcon size={14} /> Copied
                      </>
                    ) : (
                      <>
                        <CopyIcon size={14} /> Copy link
                      </>
                    )}
                  </button>
                </div>
                <p className="link-expiry-notice">
                  This link will expire on{' '}
                  <strong>
                    {new Date(createdLink.expiresAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </strong>{' '}
                  at{' '}
                  <strong>
                    {new Date(createdLink.expiresAt).toLocaleTimeString(undefined, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </strong>
                  . It cannot be used after expiration.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Live Shared View Preview */}
        <div className="consent-preview-card" aria-label="What others will see">
          <div className="preview-header">
            <h4>What others will see</h4>
            <span className="preview-tag">Protected view</span>
          </div>

          <div className="preview-body">
            <div className="preview-field">
              <span className="field-label">Candidate name:</span>
              <span className="field-val">
                {sharedView.candidateName === null ? (
                  <em className="text-muted">[Hidden per your request]</em>
                ) : offer.consent.maskName ? (
                  sharedView.candidateName
                ) : (
                  resolveCandidateName(
                    offer.metadata?.candidateName || sharedView.candidateName,
                    userDisplayName
                  )
                )}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Company:</span>
              <span className="field-val">
                {sharedView.isBenchmarkOnly ? (
                  <span className="badge-withheld">[Withheld – Benchmark mode]</span>
                ) : (
                  sharedView.company || 'Not detected'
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
              <span className="field-label">Joining date:</span>
              <span className="field-val">
                {sharedView.joiningDate || <em className="text-muted">[Withheld]</em>}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Verification status:</span>
              <span className="field-val">
                <TrustBadge status={sharedView.verificationStatus} size="small" />
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Trust score:</span>
              <span className="field-val">
                <strong>{sharedView.trustScore} / 100</strong>
              </span>
            </div>

            <div className="preview-safety-guarantee">
              <ShieldIcon size={16} className="safety-icon-svg" />
              <span>
                <strong>Privacy guarantee:</strong> Raw document text and recruiter email addresses are never included in this view.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

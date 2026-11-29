/**
 * @file src/components/ConsentPanel.tsx
 * Candidate privacy consent settings and live external viewer preview.
 * Provides accessible live toggle switches:
 *  - Mask Candidate Name
 *  - Mask Exact Joining Date
 *  - Share Compensation Benchmark Only
 * Real-time "Public Shared Card Preview" updating instantly with each switch toggle.
 * 1-Click "Copy Verification Link" button with instant toast confirmation.
 */

import React, { useState, useMemo, useCallback } from 'react';
import type { ConsentSettings, ExpiringLink, OfferItem } from '../types';
import { buildSharedView, encodeCrossBrowserPayload } from '../core/consent';
import { TrustBadge } from './TrustBadge';
import { LockIcon, ShieldIcon, CopyIcon, CheckIcon } from './Icons';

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
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const sharedView = useMemo(() => {
    return buildSharedView(offer, offer.consent);
  }, [offer]);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  const handleToggle = useCallback(
    (key: keyof ConsentSettings) => {
      const updated: ConsentSettings = {
        ...offer.consent,
        [key]: !offer.consent[key],
      };
      onUpdateConsent(offer.id, updated);
      showToast(`Privacy updated: ${key === 'maskName' ? 'Candidate Name' : key === 'maskJoiningDate' ? 'Joining Date' : 'Compensation Benchmark'} toggled.`);
    },
    [offer, onUpdateConsent]
  );

  const handleCreateLink = async () => {
    try {
      setIsGenerating(true);
      const link = await onCreateLink(offer.id, ttlHours);
      setCreatedLink(link);
      setCopied(false);
      showToast('New expiring verification link generated!');
    } finally {
      setIsGenerating(false);
    }
  };

  const fullShareUrl = useMemo(() => {
    if (!createdLink) {
      // Create an instant simulated link if not generated yet
      const hashPayload = encodeCrossBrowserPayload(offer.id, sharedView, new Date(Date.now() + ttlHours * 3600000).toISOString());
      return typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?verify_token=HP-DEMO-PREVIEW#verify=${hashPayload}`
        : '';
    }
    const hashPayload = encodeCrossBrowserPayload(offer.id, sharedView, createdLink.expiresAt);
    return `${window.location.origin}${window.location.pathname}?verify_token=${createdLink.token}#verify=${hashPayload}`;
  }, [createdLink, offer.id, sharedView, ttlHours]);

  const copyLinkUrl = async () => {
    let urlToCopy = fullShareUrl;
    if (!createdLink) {
      try {
        setIsGenerating(true);
        const link = await onCreateLink(offer.id, ttlHours);
        setCreatedLink(link);
        const hashPayload = encodeCrossBrowserPayload(offer.id, sharedView, link.expiresAt);
        urlToCopy = `${window.location.origin}${window.location.pathname}?verify_token=${link.token}#verify=${hashPayload}`;
      } catch {
        // Fallback to current url
      } finally {
        setIsGenerating(false);
      }
    }

    if (urlToCopy && navigator.clipboard) {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      showToast('Verification link copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <section className="consent-panel-container" aria-labelledby="consent-settings-heading">
      {/* Real-time Toast Confirmation */}
      {toastMessage && (
        <div className="consent-toast-notice" role="status" aria-live="polite">
          <CheckIcon size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="section-header">
        <div className="section-title-with-icon">
          <LockIcon size={20} />
          <h3 id="consent-settings-heading">Consent-Based Sharing &amp; Privacy Controls</h3>
        </div>
        <p className="section-subtext">
          Control what details verifiers, prospective employers, or colleagues can see.
          Your raw letter text and recruiter email address are cryptographically shielded and never shared.
        </p>
      </div>

      <div className="consent-grid">
        {/* Consent Switches */}
        <div className="consent-controls" role="region" aria-label="Privacy Toggles">
          {/* Switch 1: Mask Candidate Name */}
          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-mask-name">
              <span className="switch-title">Mask Candidate Name</span>
              <span className="switch-description">
                Displays your name as &quot;Candidate (Confidential)&quot; to keep your identity strictly anonymous.
              </span>
            </label>
            <input
              id="toggle-mask-name"
              type="checkbox"
              role="switch"
              aria-label="Mask Candidate Name"
              aria-checked={offer.consent.maskName}
              checked={offer.consent.maskName}
              onChange={() => handleToggle('maskName')}
            />
          </div>

          {/* Switch 2: Mask Exact Joining Date */}
          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-mask-date">
              <span className="switch-title">Mask Exact Joining Date</span>
              <span className="switch-description">
                Withholds your reporting date to protect your current employer notice period and timeline.
              </span>
            </label>
            <input
              id="toggle-mask-date"
              type="checkbox"
              role="switch"
              aria-label="Mask Exact Joining Date"
              aria-checked={offer.consent.maskJoiningDate}
              checked={offer.consent.maskJoiningDate}
              onChange={() => handleToggle('maskJoiningDate')}
            />
          </div>

          {/* Switch 3: Share Compensation Benchmark Only */}
          <div className="toggle-item">
            <label className="switch-label" htmlFor="toggle-benchmark-only">
              <span className="switch-title">Share Compensation Benchmark Only</span>
              <span className="switch-description">
                Hides company name and exact CTC, displaying only role designation and verified industry salary band.
              </span>
            </label>
            <input
              id="toggle-benchmark-only"
              type="checkbox"
              role="switch"
              aria-label="Share Compensation Benchmark Only"
              aria-checked={offer.consent.benchmarkOnly}
              checked={offer.consent.benchmarkOnly}
              onChange={() => handleToggle('benchmarkOnly')}
            />
          </div>

          {/* 1-Click Copy Verification Link & Expiring Generator */}
          <div className="expiring-link-section">
            <div className="link-section-header">
              <h4>Expiring Proof Link</h4>
              <span className="badge-secure">Zero-Knowledge</span>
            </div>
            <p className="field-hint">
              Generate a time-limited, verifiable proof link for third-party verifiers with zero registration required.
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
                aria-label="Link duration"
              >
                <option value={24}>Expires in 24 hours</option>
                <option value={48}>Expires in 48 hours (Default)</option>
                <option value={72}>Expires in 3 days</option>
                <option value={168}>Expires in 7 days</option>
              </select>

              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleCreateLink}
                disabled={isGenerating}
                aria-label="Generate Link"
              >
                {isGenerating ? 'Generating...' : 'Generate link'}
              </button>

              <button
                type="button"
                className="btn-primary btn-copy-link"
                onClick={copyLinkUrl}
                disabled={isGenerating}
                aria-label="Copy Verification Link"
              >
                {copied ? (
                  <>
                    <CheckIcon size={16} />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <CopyIcon size={16} />
                    <span>Copy Verification Link</span>
                  </>
                )}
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
                    {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                    <span>{copied ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>
                <p className="link-expiry-notice">
                  Link expires on{' '}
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
                  . Access is revoked automatically after expiry.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Real-time Public Shared Card Preview */}
        <div className="consent-preview-card" aria-label="Public Shared Card Preview" role="region">
          <div className="preview-header">
            <div className="preview-header-left">
              <span className="live-preview-pulse" aria-hidden="true" />
              <h4>Public Shared Card Preview</h4>
            </div>
            <span className="preview-tag">Live Recruiter View</span>
          </div>

          <div className="preview-card-frame">
            <div className="preview-field">
              <span className="field-label">Candidate Name:</span>
              <span className="field-val">
                {offer.consent.maskName ? (
                  <span className="badge-masked">Candidate (Confidential)</span>
                ) : (
                  <strong>{sharedView.candidateName || 'Candidate'}</strong>
                )}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Employer / Company:</span>
              <span className="field-val">
                {offer.consent.benchmarkOnly ? (
                  <span className="badge-withheld">[Withheld for Benchmark Mode]</span>
                ) : (
                  <strong>{sharedView.company || 'Not detected'}</strong>
                )}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Role Designation:</span>
              <span className="field-val">{sharedView.role || 'Software Engineer'}</span>
            </div>

            <div className="preview-field">
              <span className="field-label">Compensation:</span>
              <span className="field-val">
                {offer.consent.benchmarkOnly ? (
                  <span className="badge-benchmark-tag">Within Industry Benchmark</span>
                ) : (
                  <strong className="text-emerald">{sharedView.compensationDisplay}</strong>
                )}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Joining Date:</span>
              <span className="field-val">
                {offer.consent.maskJoiningDate ? (
                  <span className="badge-masked">[Withheld by Candidate]</span>
                ) : (
                  sharedView.joiningDate || 'Standard notice period'
                )}
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">Verification Status:</span>
              <span className="field-val">
                <TrustBadge status={sharedView.verificationStatus} size="small" />
              </span>
            </div>

            <div className="preview-field">
              <span className="field-label">System Trust Score:</span>
              <span className="field-val">
                <strong className="text-trust-score">{sharedView.trustScore} / 100</strong>
              </span>
            </div>

            <div className="preview-safety-guarantee">
              <ShieldIcon size={16} className="safety-icon-svg" />
              <span>
                <strong>Cryptographic Privacy:</strong> Raw contract document bytes and recruiter email headers are never exposed or transmitted in public view.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

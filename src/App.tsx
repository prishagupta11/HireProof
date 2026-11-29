/**
 * @file src/App.tsx
 * Main application component for OfferTrust.
 * Coordinates Role Switcher, Candidate Portal, HR Verifier, and Public Transparency Ledger.
 */

import React, { useState, useEffect, useRef } from 'react';
import { useStore } from './store/useStore';
import { RoleSwitcher } from './components/RoleSwitcher';
import { CandidatePortal } from './components/CandidatePortal';
import { HrVerifier } from './components/HrVerifier';
import { PublicLedger } from './components/PublicLedger';
import { resolveLink, resolveHashPayload } from './core/consent';
import { TrustBadge } from './components/TrustBadge';
import type { SharedOfferView } from './types';
import './styles.css';

export const App: React.FC = () => {
  const {
    state,
    setRole,
    upsertOffer,
    updateConsent,
    createLink,
    approveAndSignOffer,
    flagDiscrepancy,
    submitReport,
    confirmFraud,
    resetToSeedData,
  } = useStore();

  const [tokenView, setTokenView] = useState<{
    isOpen: boolean;
    valid: boolean;
    view?: SharedOfferView;
    reason?: string;
  }>({ isOpen: false, valid: false });

  const hasDismissedRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Close modal, restore focus, track dismissal, and clear URL params/hash
  const handleCloseModal = () => {
    hasDismissedRef.current = true;
    setTokenView((prev) => ({ ...prev, isOpen: false }));
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
    }
  };

  // Detect #verify=<payload> in hash or ?verify_token=<token> in URL
  useEffect(() => {
    if (typeof window === 'undefined' || hasDismissedRef.current) return;

    // 1. Cross-browser hash check (#verify=...)
    if (window.location.hash && window.location.hash.includes('verify=')) {
      const res = resolveHashPayload(window.location.hash);
      previousFocusRef.current = document.activeElement as HTMLElement;
      setTokenView({
        isOpen: true,
        valid: res.valid,
        view: res.view,
        reason: res.reason,
      });
      return;
    }

    // 2. Query parameter check (?verify_token=...)
    if (window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('verify_token');
      if (token) {
        const result = resolveLink(token, state.expiringLinks, state.offers);
        previousFocusRef.current = document.activeElement as HTMLElement;
        setTokenView({
          isOpen: true,
          valid: result.valid,
          view: result.view,
          reason: result.reason,
        });
      }
    }
  }, [state.expiringLinks, state.offers]);

  // Esc listener and Focus Trap inside modal
  useEffect(() => {
    if (!tokenView.isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseModal();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    // Initial focus on first element in modal
    if (modalRef.current) {
      const focusable = modalRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length > 0) {
        focusable[0].focus();
      }
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tokenView.isOpen]);

  return (
    <div className="offertrust-app">
      {/* Accessibility: Skip-to-content Link */}
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      {/* Header Landmark */}
      <header className="app-header">
        <div className="header-container">
          <div className="brand-wrapper">
            <span className="brand-icon" role="img" aria-label="Shield lock icon">
              🛡️
            </span>
            <div>
              <h1 className="brand-title">
                OfferTrust <span className="brand-badge">2026</span>
              </h1>
              <p className="brand-tagline">
                Transparent &amp; Verified Recruitment Offer Portal
              </p>
            </div>
          </div>

          <div className="hackathon-pill">
            <span>
              PromptWars 2026: <strong>Recruitment &amp; HR Verification</strong>
            </span>
            <small className="text-muted">Client-Side Privacy Architecture</small>
          </div>
        </div>
      </header>

      {/* Role Navigation Switcher */}
      <RoleSwitcher
        currentRole={state.currentRole}
        onRoleChange={setRole}
        onResetSeed={resetToSeedData}
      />

      {/* Expiring Token Verification Modal (when opened via token link) */}
      {tokenView.isOpen && (
        <div
          className="modal-backdrop"
          onClick={handleCloseModal}
          role="presentation"
        >
          <div
            ref={modalRef}
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="token-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="token-modal-title">🔐 Secure Token Verification Result</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={handleCloseModal}
                aria-label="Close verification modal"
              >
                ✕
              </button>
            </div>

            {tokenView.valid && tokenView.view ? (
              <div className="token-verified-view">
                <div className="alert alert-info">
                  <strong>Link Verified:</strong> Access granted under candidate privacy consent.
                </div>
                <p className="demo-link-note text-muted text-sm" style={{ marginTop: '0.5rem', marginBottom: '1rem' }}>
                  Tamper-evident demo link; no server authentication.
                </p>
                <div className="audit-specs-list" style={{ marginTop: '1rem' }}>
                  <div className="spec-row">
                    <span className="spec-label">Candidate Name:</span>
                    <span className="spec-val">
                      {tokenView.view.candidateName || <em className="text-muted">[Hidden]</em>}
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Company:</span>
                    <span className="spec-val">
                      {tokenView.view.isBenchmarkOnly ? (
                        <span className="badge-withheld">[Withheld - Benchmark Only]</span>
                      ) : (
                        tokenView.view.company || 'Unknown'
                      )}
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Designation:</span>
                    <span className="spec-val">{tokenView.view.role}</span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Compensation:</span>
                    <span className="spec-val">
                      <strong>{tokenView.view.compensationDisplay}</strong>
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Status:</span>
                    <span className="spec-val">
                      <TrustBadge status={tokenView.view.verificationStatus} size="small" />
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Trust Score:</span>
                    <span className="spec-val">
                      <strong>{tokenView.view.trustScore} / 100</strong>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="alert alert-danger" role="alert">
                <strong>Access Denied:</strong> {tokenView.reason || 'Invalid or expired token.'}
                <p className="demo-link-note text-muted text-sm" style={{ marginTop: '0.5rem' }}>
                  Tamper-evident demo link; no server authentication.
                </p>
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={handleCloseModal}
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Landmark */}
      <main id="main" className="main-content">
        {state.currentRole === 'candidate' && (
          <CandidatePortal
            existingOffers={state.offers}
            officialDomains={state.officialDomains}
            blacklistEntries={state.blacklistEntries}
            fraudReports={state.fraudReports}
            onSaveOffer={upsertOffer}
            onUpdateConsent={updateConsent}
            onCreateLink={createLink}
          />
        )}

        {state.currentRole === 'hr' && (
          <HrVerifier
            offers={state.offers}
            currentRole={state.currentRole}
            onApproveAndSign={approveAndSignOffer}
            onFlagDiscrepancy={flagDiscrepancy}
            onConfirmFraud={confirmFraud}
          />
        )}

        {state.currentRole === 'auditor' && (
          <PublicLedger
            offers={state.offers}
            blacklistEntries={state.blacklistEntries}
            currentRole={state.currentRole}
            onSubmitReport={submitReport}
          />
        )}
      </main>

      {/* Footer Landmark */}
      <footer className="app-footer">
        <div className="footer-container">
          <div>
            <strong>OfferTrust Portal</strong> &copy; PromptWars 2026. Cryptographically verifiable,
            client-side candidate privacy.
          </div>
          <div>
            <span>Status: Verified Local Engine (Web Crypto ECDSA + SHA-256)</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

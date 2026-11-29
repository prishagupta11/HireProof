/**
 * @file src/App.tsx
 * Root component for HireProof – A Transparent and Verified Recruitment Offer Portal.
 * Coordinates simulated authentication, session management, candidate portal,
 * HR verifier dashboard, public transparency ledger, and accessible modal views.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from './store/useStore';
import { useAuth } from './store/useAuth';
import { HeaderNav } from './components/HeaderNav';
import { AuthView } from './components/AuthView';
import { CandidatePortal } from './components/CandidatePortal';
import { CandidateMyOffers } from './components/CandidateMyOffers';
import { HrVerifier } from './components/HrVerifier';
import { PublicLedger } from './components/PublicLedger';
import { resolveLink, resolveHashPayload } from './core/consent';
import { TrustBadge } from './components/TrustBadge';
import type { SharedOfferView, OfferItem } from './types';
import './styles.css';

type ActiveView = 'candidate' | 'candidate_my_offers' | 'hr' | 'auditor' | 'auth';
type FooterModalType = 'none' | 'scoring' | 'privacy' | 'assumptions';

export const App: React.FC = () => {
  const {
    state,
    upsertOffer,
    deleteOffer,
    updateConsent,
    createLink,
    approveAndSignOffer,
    flagDiscrepancy,
    submitReport,
    confirmFraud,
    resetToSeedData,
  } = useStore();

  const auth = useAuth();

  // Navigation view state
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('verify_token')) {
      return 'auditor';
    }
    return auth.session ? (auth.session.user.accountType === 'hr' ? 'hr' : 'candidate') : 'auth';
  });

  const [authNotice, setAuthNotice] = useState<string | undefined>(undefined);
  const [selectedOfferToInspect, setSelectedOfferToInspect] = useState<OfferItem | null>(null);

  // Footer modal dialogs state
  const [footerModal, setFooterModal] = useState<FooterModalType>('none');
  const footerModalRef = useRef<HTMLDivElement>(null);

  // Token verification modal state
  const [tokenView, setTokenView] = useState<{
    isOpen: boolean;
    valid: boolean;
    view?: SharedOfferView;
    reason?: string;
  }>({ isOpen: false, valid: false });

  const hasDismissedTokenRef = useRef<boolean>(false);
  const tokenModalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Synchronize view when session changes
  useEffect(() => {
    if (auth.session) {
      setAuthNotice(undefined);
      if (activeView === 'auth') {
        setActiveView(auth.session.user.accountType === 'hr' ? 'hr' : 'candidate');
      }
    } else {
      if (activeView === 'candidate' || activeView === 'candidate_my_offers' || activeView === 'hr') {
        setActiveView('auth');
      }
    }
  }, [auth.session]);

  // Handle navigation
  const handleNavigate = useCallback(
    (view: ActiveView) => {
      setAuthNotice(undefined);
      if ((view === 'candidate' || view === 'candidate_my_offers' || view === 'hr') && !auth.session) {
        setAuthNotice('Please sign in or use a sample evaluation account to access that area.');
        setActiveView('auth');
        return;
      }
      setActiveView(view);
    },
    [auth.session]
  );

  // Token dismissal handler
  const handleCloseTokenModal = () => {
    hasDismissedTokenRef.current = true;
    setTokenView((prev) => ({ ...prev, isOpen: false }));
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
    }
  };

  // Inspect URL parameters for expiring share tokens and hashes
  useEffect(() => {
    if (typeof window === 'undefined' || hasDismissedTokenRef.current) return;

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

  // Escape key and focus trap for token modal
  useEffect(() => {
    if (!tokenView.isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseTokenModal();
        return;
      }

      if (e.key === 'Tab' && tokenModalRef.current) {
        const focusableElements = tokenModalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;
        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    if (tokenModalRef.current) {
      const focusable = tokenModalRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length > 0) focusable[0].focus();
    }

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tokenView.isOpen]);

  // Escape key for footer modals
  useEffect(() => {
    if (footerModal === 'none') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFooterModal('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [footerModal]);

  // Filter candidate offers for the logged-in candidate
  const candidateOffers = React.useMemo(() => {
    if (!auth.session) return [];
    const userId = auth.session.user.id;
    // Show offers created by this user or, for sample candidate, include sample offers
    return state.offers.filter((o: OfferItem) => o.ownerId === userId || (auth.session?.isSample && o.ownerId === 'user-sample-candidate'));
  }, [state.offers, auth.session]);

  const authUserContext = React.useMemo(() => {
    if (!auth.session) return null;
    return {
      id: auth.session.user.id,
      accountType: auth.session.user.accountType,
      company: auth.session.user.company,
    };
  }, [auth.session]);

  // Compute effective view based on authentication status and user account type
  const effectiveView: ActiveView = !auth.session
    ? (activeView === 'auditor' ? 'auditor' : 'auth')
    : (activeView === 'auth' ? (auth.session.user.accountType === 'hr' ? 'hr' : 'candidate') : activeView);

  return (
    <div className="hireproof-app">
      {/* Skip to Content Link */}
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      {/* Header Landmark */}
      <HeaderNav
        session={auth.session}
        activeView={effectiveView}
        onNavigate={handleNavigate}
        onSignOut={() => {
          auth.signOut();
          setActiveView('auth');
        }}
        isSessionExpiringSoon={auth.isSessionExpiringSoon}
        onExtendSession={auth.extendSession}
      />

      {/* Main Landmark */}
      <main id="main" className="main-content">
        {/* Unauthenticated View */}
        {effectiveView === 'auth' && (
          <AuthView
            onSignIn={async (email, password) => {
              const res = await auth.signIn(email, password);
              if (res.success) {
                // View will switch automatically
              }
              return res;
            }}
            onSignUp={auth.signUp}
            onSignInAsSample={(accountType) => {
              auth.signInAsSample(accountType);
              setActiveView(accountType === 'hr' ? 'hr' : 'candidate');
            }}
            onContinueAsVisitor={() => setActiveView('auditor')}
            lockoutSeconds={auth.lockoutSeconds}
            noticeMessage={authNotice}
          />
        )}

        {/* Candidate Offer Verification Stepper */}
        {effectiveView === 'candidate' && (
          <CandidatePortal
            existingOffers={state.offers}
            officialDomains={state.officialDomains}
            blacklistEntries={state.blacklistEntries}
            fraudReports={state.fraudReports}
            onSaveOffer={(offer) => upsertOffer(offer, authUserContext)}
            onUpdateConsent={(offerId, consent) => updateConsent(offerId, consent, authUserContext)}
            onCreateLink={createLink}
            isSampleUser={auth.session?.isSample}
            selectedOfferToView={selectedOfferToInspect}
            onClearSelectedOffer={() => setSelectedOfferToInspect(null)}
          />
        )}

        {/* Candidate "My Offers" Table */}
        {effectiveView === 'candidate_my_offers' && (
          <CandidateMyOffers
            offers={candidateOffers}
            onViewOffer={(offer) => {
              setSelectedOfferToInspect(offer);
              setActiveView('candidate');
            }}
            onDeleteOffer={(offerId) => deleteOffer(offerId, authUserContext)}
            onStartNewVerification={() => {
              setSelectedOfferToInspect(null);
              setActiveView('candidate');
            }}
          />
        )}

        {/* HR Verifier Dashboard */}
        {effectiveView === 'hr' && (
          <HrVerifier
            offers={state.offers}
            currentUser={auth.session}
            currentRole={auth.session?.user.accountType || 'hr'}
            onApproveAndSign={(offerId, hrId) => approveAndSignOffer(offerId, hrId)}
            onFlagDiscrepancy={(offerId, reason, hrId) => flagDiscrepancy(offerId, reason, hrId)}
            onConfirmFraud={confirmFraud}
          />
        )}

        {/* Public Transparency Ledger (Auditor Access) */}
        {effectiveView === 'auditor' && (
          <PublicLedger
            offers={state.offers}
            blacklistEntries={state.blacklistEntries}
            currentRole="auditor"
            onSubmitReport={submitReport}
          />
        )}
      </main>

      {/* Expiring Token Verification Modal */}
      {tokenView.isOpen && (
        <div className="modal-backdrop" onClick={handleCloseTokenModal} role="presentation">
          <div
            ref={tokenModalRef}
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="token-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="token-modal-title">Offer verification result</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={handleCloseTokenModal}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            {tokenView.valid && tokenView.view ? (
              <div className="token-verified-view">
                <div className="alert alert-info" role="status">
                  <strong>Access granted:</strong> Verified under candidate privacy settings.
                </div>
                <div className="audit-specs-list" style={{ marginTop: '1rem' }}>
                  <div className="spec-row">
                    <span className="spec-label">Candidate:</span>
                    <span className="spec-val">
                      {tokenView.view.candidateName || <em className="text-muted">[Hidden per candidate settings]</em>}
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Organization:</span>
                    <span className="spec-val">
                      {tokenView.view.isBenchmarkOnly ? (
                        <span className="badge-withheld">[Withheld for benchmark privacy]</span>
                      ) : (
                        tokenView.view.company || 'Unknown'
                      )}
                    </span>
                  </div>
                  <div className="spec-row">
                    <span className="spec-label">Role:</span>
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
                    <span className="spec-label">Trust score:</span>
                    <span className="spec-val">
                      <strong>{tokenView.view.trustScore} / 100</strong>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="alert alert-danger" role="alert">
                <strong>Access denied:</strong> {tokenView.reason || 'This link is invalid or has expired.'}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={handleCloseTokenModal}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Modal: How Scoring Works */}
      {footerModal === 'scoring' && (
        <div className="modal-backdrop" onClick={() => setFooterModal('none')} role="presentation">
          <div
            ref={footerModalRef}
            className="modal-card modal-card-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scoring-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="scoring-modal-title">How offer trust scoring works</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setFooterModal('none')}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div className="info-modal-content">
              <p>
                Every offer begins with a baseline trust score of <strong>100</strong>. Our pure verification engine checks
                19 independent heuristic and cryptographic rules across domain authenticity, formatting, recruiter credentials,
                market compensation, and blacklist history.
              </p>

              <h4 className="mt-4 font-semibold">Score bands &amp; verdicts</h4>
              <ul className="info-bullets-list">
                <li>
                  <strong>80–100 (Looks genuine):</strong> Meets authenticity standards; no high-risk flags detected.
                </li>
                <li>
                  <strong>50–79 (Proceed with caution):</strong> Contains non-standard items or suspicious anomalies requiring human review.
                </li>
                <li>
                  <strong>0–49 (High risk):</strong> Multiple red flags or a critical safety violation (e.g. advance fee demand or known blacklist match). Do not share documents or money.
                </li>
                <li>
                  <strong>Already on file:</strong> The exact same offer text fingerprint has already been submitted to HireProof.
                </li>
              </ul>

              <h4 className="mt-4 font-semibold">Severity caps</h4>
              <p>
                To protect candidates from severe fraud, specific severity caps are applied:
              </p>
              <ul className="info-bullets-list">
                <li>Any <strong>critical</strong> finding (advance payment requests, confirmed fraud blacklist) immediately caps the score at <strong>39</strong> (High risk).</li>
                <li>Any single deduction of <strong>20 points or greater</strong> caps the score at <strong>74</strong> (Proceed with caution).</li>
              </ul>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={() => setFooterModal('none')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Modal: Privacy Policy */}
      {footerModal === 'privacy' && (
        <div className="modal-backdrop" onClick={() => setFooterModal('none')} role="presentation">
          <div
            className="modal-card modal-card-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="privacy-modal-title">Privacy architecture</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setFooterModal('none')}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div className="info-modal-content">
              <p>
                HireProof is built from the ground up to protect candidate privacy without relying on remote servers to process sensitive offer letters:
              </p>
              <ul className="info-bullets-list">
                <li>
                  <strong>Client-side verification:</strong> All text normalization, metadata parsing, and heuristic rule evaluations run entirely within your local browser.
                </li>
                <li>
                  <strong>Cryptographic fingerprints:</strong> Offers and evidence files are identified via irreversible SHA-256 digests. Raw document text is never stored in public registries.
                </li>
                <li>
                  <strong>Password security:</strong> Accounts use PBKDF2-SHA-256 with 150,000 iterations and unique random 16-byte salts per user. Plaintext passwords never exist in storage.
                </li>
                <li>
                  <strong>Candidate-directed sharing:</strong> You decide what prospective employers or verifiers see. You can mask your name, hide compensation, or share only aggregate numbers.
                </li>
              </ul>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={() => setFooterModal('none')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Modal: Architectural Assumptions */}
      {footerModal === 'assumptions' && (
        <div className="modal-backdrop" onClick={() => setFooterModal('none')} role="presentation">
          <div
            className="modal-card modal-card-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assumptions-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="assumptions-modal-title">System assumptions</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setFooterModal('none')}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div className="info-modal-content">
              <p>
                To deliver an accessible, zero-dependency, demo-ready application for the hackathon vertical (OfferTrust – Recruitment &amp; HR Verification), HireProof operates under these explicit design decisions:
              </p>
              <ul className="info-bullets-list">
                <li>
                  <strong>Browser persistence:</strong> Application state, user accounts, and audit entries persist via standard browser storage (localStorage and sessionStorage).
                </li>
                <li>
                  <strong>Official domain registry:</strong> HR user accounts and recruiter email domains are matched against a curated registry of recognized organizational domains (e.g. google.com, amazon.com, infosys.com).
                </li>
                <li>
                  <strong>In-browser digital signatures:</strong> Authorized HR verifiers generate ECDSA P-256 keypairs using standard W3C Web Crypto (`crypto.subtle`) directly in the browser.
                </li>
              </ul>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={() => setFooterModal('none')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Landmark */}
      <footer className="app-footer">
        <div className="footer-container">
          <div className="footer-brand-section">
            <span className="footer-brand-name">HireProof</span>
            <span className="footer-tagline">
              Transparent &amp; Verified Recruitment Offer Portal
            </span>
          </div>

          <div className="footer-links-row">
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setFooterModal('scoring')}
            >
              How scoring works
            </button>
            <span className="footer-dot">•</span>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setFooterModal('privacy')}
            >
              Privacy architecture
            </button>
            <span className="footer-dot">•</span>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setFooterModal('assumptions')}
            >
              Assumptions
            </button>
            <span className="footer-dot">•</span>
            <button
              type="button"
              className="footer-link-btn footer-reset-btn"
              onClick={() => {
                resetToSeedData();
                window.location.reload();
              }}
              title="Reset all browser storage back to initial demonstration state"
            >
              Reset sample data
            </button>
          </div>

          <div className="footer-security-note">
            <span>Client-side verification engine • W3C Web Crypto (ECDSA P-256 &amp; SHA-256)</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

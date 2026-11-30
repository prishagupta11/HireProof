/**
 * @file src/App.tsx
 * Root component for HireProof – A Transparent and Verified Recruitment Offer Portal.
 * Coordinates editorial landing page, calm check screen, simulated authentication,
 * candidate saved offers, HR verifier dashboard, public transparency ledger, and modals.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from './store/useStore';
import { useAuth } from './store/useAuth';
import { HeaderNav, type AppView } from './components/HeaderNav';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { CandidatePortal } from './components/CandidatePortal';
import { CandidateMyOffers } from './components/CandidateMyOffers';
import { HrVerifier } from './components/HrVerifier';
import { PublicLedger } from './components/PublicLedger';
import { CompaniesPage } from './components/CompaniesPage';
import { resolveLink } from './core/consent';
import { TrustBadge } from './components/TrustBadge';
import type { SharedOfferView, OfferItem } from './types';
import './styles.css';

type FooterModalType = 'none' | 'scoring' | 'privacy' | 'assumptions';

function getInitialRoute(): AppView {
  if (typeof window === 'undefined') return 'landing';
  const path = window.location.pathname.toLowerCase();
  if (path === '/check') return 'check';
  if (path === '/reports' || path === '/ledger') return 'auditor';
  if (path === '/companies') return 'companies';
  if (path === '/sign-in' || path === '/login') return 'auth';
  if (path === '/my-offers') return 'candidate_my_offers';
  if (path === '/hr') return 'hr';
  return 'landing';
}

function routeToPath(view: AppView): string {
  switch (view) {
    case 'landing':
      return '/';
    case 'check':
      return '/check';
    case 'auditor':
      return '/reports';
    case 'companies':
      return '/companies';
    case 'auth':
      return '/sign-in';
    case 'candidate_my_offers':
      return '/my-offers';
    case 'hr':
      return '/hr';
    default:
      return '/';
  }
}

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
    postPublicReply,
    disputeListing,
    confirmFraud,
    revokeLink,
    addCompanyRecruiter,
    removeCompanyRecruiter,
    publishCompanyDomain,
    markCompanyIssuance,
    resetToSeedData,
  } = useStore();

  const auth = useAuth();

  // Navigation view state based on current URL path
  const [activeView, setActiveView] = useState<AppView>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('verify_token')) {
      return 'auditor';
    }
    return getInitialRoute();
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

  // Listen to browser forward/back buttons
  useEffect(() => {
    const handlePopState = () => {
      setActiveView(getInitialRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Synchronize view when session state changes (e.g. login/logout)
  useEffect(() => {
    if (auth.session) {
      setAuthNotice(undefined);
      if (activeView === 'auth') {
        const dest: AppView = auth.session.user.accountType === 'hr' ? 'hr' : 'check';
        const path = routeToPath(dest);
        if (typeof window !== 'undefined' && window.location.pathname !== path) {
          window.history.pushState(null, '', path);
        }
        setActiveView(dest);
      }
    } else {
      if (activeView === 'candidate_my_offers' || activeView === 'hr') {
        const path = routeToPath('auth');
        if (typeof window !== 'undefined' && window.location.pathname !== path) {
          window.history.pushState(null, '', path);
        }
        setActiveView('auth');
      }
    }
  }, [auth.session]);

  // Handle programmatic and user navigation
  const handleNavigate = useCallback(
    (view: AppView, anchor?: string) => {
      setAuthNotice(undefined);

      // Protected route checks
      if (view === 'candidate_my_offers' && !auth.session) {
        setAuthNotice('Please sign in to view your saved offers.');
        const path = routeToPath('auth');
        if (typeof window !== 'undefined' && window.location.pathname !== path) {
          window.history.pushState(null, '', path);
        }
        setActiveView('auth');
        return;
      }

      if (view === 'hr' && (!auth.session || auth.session.user.accountType !== 'hr')) {
        setAuthNotice('Please sign in with your verified corporate HR account to access this area.');
        const path = routeToPath('auth');
        if (typeof window !== 'undefined' && window.location.pathname !== path) {
          window.history.pushState(null, '', path);
        }
        setActiveView('auth');
        return;
      }

      const path = routeToPath(view);
      if (typeof window !== 'undefined') {
        const fullPath = anchor ? `${path}#${anchor}` : path;
        if (window.location.pathname !== path || (anchor && window.location.hash !== `#${anchor}`)) {
          window.history.pushState(null, '', fullPath);
        }
        if (anchor) {
          setTimeout(() => {
            const el = document.getElementById(anchor);
            if (el) {
              el.scrollIntoView({ behavior: 'smooth' });
            }
          }, 50);
        }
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

  // Inspect URL parameters for opaque 128-bit expiring share tokens (never decode data from URL)
  useEffect(() => {
    if (typeof window === 'undefined' || hasDismissedTokenRef.current) return;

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
    return state.offers.filter(
      (o: OfferItem) =>
        o.ownerId === userId || (auth.session?.isSample && o.ownerId === 'user-sample-candidate')
    );
  }, [state.offers, auth.session]);

  const authUserContext = React.useMemo(() => {
    if (!auth.session) return null;
    return {
      id: auth.session.user.id,
      accountType: auth.session.user.accountType,
      company: auth.session.user.company,
    };
  }, [auth.session]);

  // Compute effective view based on authentication constraints
  const effectiveView: AppView = (() => {
    if (activeView === 'candidate_my_offers' && !auth.session) return 'auth';
    if (activeView === 'hr' && (!auth.session || auth.session.user.accountType !== 'hr')) return 'auth';
    return activeView;
  })();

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
          handleNavigate('landing');
        }}
        isSessionExpiringSoon={auth.isSessionExpiringSoon}
        onExtendSession={auth.extendSession}
      />

      {/* Main Landmark */}
      <main id="main" className="main-content">
        {/* Landing Page (Route "/") */}
        {effectiveView === 'landing' && (
          <LandingPage
            onCheckOffer={() => handleNavigate('check')}
            onSignIn={() => handleNavigate('auth')}
            onGoToHR={() => handleNavigate('hr')}
            onGoToScams={() => handleNavigate('auditor')}
            onOpenScoringModal={() => setFooterModal('scoring')}
            onOpenPrivacyModal={() => setFooterModal('privacy')}
            onOpenLimitsModal={() => setFooterModal('assumptions')}
            blacklistEntries={state.blacklistEntries}
            fraudReports={state.fraudReports}
          />
        )}

        {/* Check Screen (Route "/check") */}
        {effectiveView === 'check' && (
          <CandidatePortal
            existingOffers={state.offers}
            officialDomains={state.officialDomains}
            blacklistEntries={state.blacklistEntries}
            fraudReports={state.fraudReports}
            companyRegistry={state.companyRegistry}
            onSaveOffer={(offer) => upsertOffer(offer, authUserContext)}
            onUpdateConsent={(offerId, consent) => updateConsent(offerId, consent, authUserContext)}
            onCreateLink={createLink}
            isSampleUser={auth.session?.isSample}
            userDisplayName={auth.user?.fullName || null}
            selectedOfferToView={selectedOfferToInspect}
            onClearSelectedOffer={() => setSelectedOfferToInspect(null)}
          />
        )}

        {/* Unauthenticated Sign-in / Sign-up View (Route "/sign-in") */}
        {effectiveView === 'auth' && (
          <AuthView
            onSignIn={async (email, password) => {
              const res = await auth.signIn(email, password);
              if (res.success) {
                // View will synchronize via session useEffect
              }
              return res;
            }}
            onSignUp={auth.signUp}
            onSignInWithGoogle={auth.signInWithGoogle}
            onSignInAsSample={(accountType) => {
              auth.signInAsSample(accountType);
              handleNavigate(accountType === 'hr' ? 'hr' : 'check');
            }}
            onContinueAsVisitor={() => handleNavigate('auditor')}
            lockoutSeconds={auth.lockoutSeconds}
            noticeMessage={authNotice}
          />
        )}

        {/* Candidate "My Offers" Table (Route "/my-offers") */}
        {effectiveView === 'candidate_my_offers' && (
          <CandidateMyOffers
            offers={candidateOffers}
            expiringLinks={state.expiringLinks}
            onRevokeLink={(linkId) => revokeLink(linkId, authUserContext)}
            onViewOffer={(offer) => {
              setSelectedOfferToInspect(offer);
              handleNavigate('check');
            }}
            onDeleteOffer={(offerId) => deleteOffer(offerId, authUserContext)}
            onStartNewVerification={() => {
              setSelectedOfferToInspect(null);
              handleNavigate('check');
            }}
          />
        )}

        {/* HR Verifier Dashboard (Route "/hr") */}
        {effectiveView === 'hr' && (
          <HrVerifier
            offers={state.offers}
            currentUser={auth.session}
            currentRole={auth.session?.user.accountType || 'hr'}
            companyRegistry={state.companyRegistry}
            onApproveAndSign={(offerId, hrId) => approveAndSignOffer(offerId, hrId)}
            onFlagDiscrepancy={(offerId, reason, hrId) => flagDiscrepancy(offerId, reason, hrId)}
            onConfirmFraud={confirmFraud}
            onAddRecruiterEmail={(email) => {
              if (!auth.session?.user.company) return;
              addCompanyRecruiter(auth.session.user.company, email, {
                ...auth.session.user,
                isSample: auth.session.isSample,
              });
            }}
            onRemoveRecruiterEmail={(email) => {
              if (!auth.session?.user.company) return;
              removeCompanyRecruiter(auth.session.user.company, email, {
                ...auth.session.user,
                isSample: auth.session.isSample,
              });
            }}
            onPublishDomain={(domain) => {
              if (!auth.session?.user.company) return;
              publishCompanyDomain(auth.session.user.company, domain, {
                ...auth.session.user,
                isSample: auth.session.isSample,
              });
            }}
            onMarkIssuance={(refOrHash, status, reason) => {
              if (!auth.session?.user.company) return;
              markCompanyIssuance(auth.session.user.company, refOrHash, status, reason, {
                ...auth.session.user,
                isSample: auth.session.isSample,
              });
            }}
          />
        )}

        {/* Public Companies Directory (Route "/companies") */}
        {effectiveView === 'companies' && (
          <CompaniesPage companyRegistry={state.companyRegistry} />
        )}

        {/* Public Transparency Ledger (Route "/reports") */}
        {effectiveView === 'auditor' && (
          <PublicLedger
            offers={state.offers}
            blacklistEntries={state.blacklistEntries}
            currentRole={auth.session?.user.accountType || 'auditor'}
            currentUser={auth.session}
            onSubmitReport={(data) =>
              submitReport({
                ...data,
                reporterId: auth.user?.id || '',
                reporterAccountCreatedAt: auth.user?.createdAt,
              })
            }
            onPostPublicReply={postPublicReply}
            onDisputeListing={disputeListing}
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
              <button type="button" className="btn-editorial-primary" onClick={handleCloseTokenModal}>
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
              <button type="button" className="btn-editorial-primary" onClick={() => setFooterModal('none')}>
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
                  <strong>Cryptographic fingerprints:</strong> Offers and evidence files are identified via irreversible SHA-256 digests. Raw document text is never stored in browser storage or public registries—only the fingerprint, extracted details, and findings are saved.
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
              <button type="button" className="btn-editorial-primary" onClick={() => setFooterModal('none')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Modal: Architectural Assumptions / Limitations */}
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
              <h3 id="assumptions-modal-title">Limitations &amp; Assumptions</h3>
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
                  <strong>Risk signal, not legal guarantee:</strong> HireProof provides an algorithmic and heuristic trust signal based on public records and cryptographic checks. It is not legal counsel.
                </li>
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
              <button type="button" className="btn-editorial-primary" onClick={() => setFooterModal('none')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quiet App Footer (rendered when not on landing page) */}
      {effectiveView !== 'landing' && (
        <footer className="editorial-app-footer">
          <div className="footer-content-row">
            <div className="footer-brand-copy">
              <button
                type="button"
                className="footer-wordmark-btn"
                onClick={() => handleNavigate('landing')}
              >
                HireProof
              </button>
              <span className="footer-copyright">&copy; {new Date().getFullYear()} HireProof. All rights reserved.</span>
            </div>
            <div className="footer-links">
              <button
                type="button"
                className="footer-nav-link"
                onClick={() => setFooterModal('scoring')}
              >
                How scoring works
              </button>
              <span className="footer-sep">/</span>
              <button
                type="button"
                className="footer-nav-link"
                onClick={() => setFooterModal('privacy')}
              >
                Privacy
              </button>
              <span className="footer-sep">/</span>
              <button
                type="button"
                className="footer-nav-link"
                onClick={() => setFooterModal('assumptions')}
              >
                Limitations
              </button>
              <span className="footer-sep">/</span>
              <button
                type="button"
                className="footer-nav-link footer-reset-link"
                onClick={() => {
                  resetToSeedData();
                  window.location.reload();
                }}
                title="Reset sample data"
              >
                Reset sample data
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};

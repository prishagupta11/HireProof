/**
 * @file src/components/LandingPage.tsx
 * Editorial, left-aligned landing page for HireProof.
 * Designed to communicate purpose, audience, immediate action, and trust within 5 seconds.
 */

import React from 'react';
import type { BlacklistEntry, FraudReport } from '../types';

export interface LandingPageProps {
  onCheckOffer: () => void;
  onSignIn: () => void;
  onGoToHR: () => void;
  onGoToScams: () => void;
  onOpenScoringModal: () => void;
  onOpenPrivacyModal: () => void;
  onOpenLimitsModal: () => void;
  blacklistEntries?: BlacklistEntry[];
  fraudReports?: FraudReport[];
  onSignInWithGoogle?: () => void;
  onSignInAsGuest?: (role?: 'candidate' | 'hr') => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onCheckOffer,
  onSignIn,
  onGoToHR,
  onGoToScams,
  onOpenScoringModal,
  onOpenPrivacyModal,
  onOpenLimitsModal,
  blacklistEntries = [],
  fraudReports = [],
  onSignInWithGoogle,
  onSignInAsGuest,
}) => {
  // Derive top recent scam reports
  const recentScams = React.useMemo(() => {
    if (fraudReports.length > 0) {
      return fraudReports.slice(0, 4).map((r) => ({
        target: r.target,
        reason: r.reason,
        date: r.timestamp.slice(0, 10),
        status: r.status === 'Verified Fraud' ? 'Confirmed fraud' : 'Under review',
      }));
    }
    return blacklistEntries.slice(0, 4).map((b) => ({
      target: b.target,
      reason: b.reports[0]?.reason || 'Flagged for fraudulent recruitment activity.',
      date: b.lastUpdated.slice(0, 10),
      status: b.status === 'Verified Fraud' ? 'Confirmed fraud' : 'Under review',
    }));
  }, [blacklistEntries, fraudReports]);

  return (
    <div className="landing-page">
      {/* 1. Hero Section: Left Copy, Right Example Result */}
      <section className="landing-hero" aria-labelledby="hero-heading">
        <div className="hero-columns">
          {/* Left Column */}
          <div className="hero-left">
            <h1 id="hero-heading" className="hero-title">
              Got a job offer? Check that it&apos;s real before you accept.
            </h1>
            <p className="hero-paragraph">
              Paste your offer letter. HireProof checks the sender&apos;s email address, the salary and the clauses,
              then tells you in plain words what looks wrong. Your letter stays on your device.
            </p>
            <div className="hero-actions">
              <button
                type="button"
                className="btn-editorial-primary"
                onClick={onCheckOffer}
              >
                Check my offer letter
              </button>
              {onSignInAsGuest && (
                <button
                  type="button"
                  className="btn-editorial-guest"
                  onClick={() => onSignInAsGuest('candidate')}
                  aria-label="Continue as Demo Guest No Login Required"
                >
                  ⚡ Continue as Demo Guest (No Login Required)
                </button>
              )}
              {onSignInWithGoogle && (
                <button
                  type="button"
                  className="btn-editorial-google"
                  onClick={onSignInWithGoogle}
                  aria-label="Sign in with Google"
                >
                  <svg className="google-g-sm" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>Sign in with Google</span>
                </button>
              )}
              <button
                type="button"
                className="editorial-text-link"
                onClick={onGoToHR}
              >
                I&apos;m an HR professional verifying an offer
              </button>
              <button
                type="button"
                className="editorial-text-link"
                onClick={onSignIn}
              >
                Sign in to existing account
              </button>
            </div>
          </div>

          {/* Right Column: Static Example Result */}
          <div className="hero-right">
            <div className="example-panel" aria-label="Example verification result">
              <div className="example-tag">Example</div>
              <div className="example-header">
                <div className="example-target-info">
                  <span className="example-company">Claimed employer: Google</span>
                  <span className="example-sender">Sender: <code>hr@g00gle-hr.com</code></span>
                </div>
                <div className="example-verdict-box status-red">
                  <span className="verdict-label">High risk</span>
                  <span className="verdict-score">Score: 55 / 100</span>
                </div>
              </div>

              <div className="example-divider" />

              <div className="example-findings">
                <div className="example-finding-row finding-concern">
                  <span className="bullet-indicator concern-bullet">✕</span>
                  <span className="finding-text">The sender&apos;s domain imitates google.com</span>
                </div>
                <div className="example-finding-row finding-fine">
                  <span className="bullet-indicator fine-bullet">✓</span>
                  <span className="finding-text">Salary is within the normal range</span>
                </div>
                <div className="example-finding-row finding-fine">
                  <span className="bullet-indicator fine-bullet">✓</span>
                  <span className="finding-text">All standard clauses are present</span>
                </div>
              </div>

              <p className="example-caption">
                HireProof lists every specific check so you know exactly why an offer is flagged.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. What happens when you check an offer */}
      <section id="how-it-works" className="landing-section" aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className="section-serif-heading">
          What happens when you check an offer
        </h2>
        <div className="numbered-steps-narrow">
          <div className="step-row">
            <span className="step-numeral">1</span>
            <p className="step-copy">
              We read the letter and pick out the company, role, salary and sender.
            </p>
          </div>
          <div className="step-row">
            <span className="step-numeral">2</span>
            <p className="step-copy">
              We compare them with known company domains, salary ranges and required clauses.
            </p>
          </div>
          <div className="step-row">
            <span className="step-numeral">3</span>
            <p className="step-copy">
              You get a score with every reason listed, plus options to share proof with a recruiter without exposing your name.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Who uses it */}
      <section className="landing-section" aria-labelledby="who-uses-it-heading">
        <h2 id="who-uses-it-heading" className="section-serif-heading">
          Who uses it
        </h2>
        <dl className="editorial-definition-list">
          <div className="definition-row">
            <dt className="definition-term">Candidates</dt>
            <dd className="definition-desc">
              Check an offer before signing or resigning from your current job.
              <button
                type="button"
                className="inline-editorial-link"
                onClick={onCheckOffer}
              >
                Check an offer &rarr;
              </button>
            </dd>
          </div>

          <div className="definition-row">
            <dt className="definition-term">HR teams</dt>
            <dd className="definition-desc">
              Protect your brand by countersigning authentic offers and investigating scam reports.
              <button
                type="button"
                className="inline-editorial-link"
                onClick={onGoToHR}
              >
                Sign in to HR portal &rarr;
              </button>
            </dd>
          </div>

          <div className="definition-row">
            <dt className="definition-term">Anyone researching a recruiter</dt>
            <dd className="definition-desc">
              Look up recruiters and email domains in our confirmed scam database.
              <button
                type="button"
                className="inline-editorial-link"
                onClick={onGoToScams}
              >
                View scam reports &rarr;
              </button>
            </dd>
          </div>
        </dl>
      </section>

      {/* 4. Recently confirmed scams */}
      <section id="scam-reports" className="landing-section" aria-labelledby="scams-heading">
        <div className="section-header-row">
          <h2 id="scams-heading" className="section-serif-heading">
            Recently confirmed scams
          </h2>
          <button
            type="button"
            className="editorial-text-link"
            onClick={onGoToScams}
          >
            See all reports &rarr;
          </button>
        </div>

        <div className="editorial-table-wrap">
          <table className="editorial-table" aria-label="Recently confirmed scams">
            <thead>
              <tr>
                <th scope="col">Entity or email</th>
                <th scope="col">Reason</th>
                <th scope="col">Date</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentScams.map((scam, i) => (
                <tr key={i}>
                  <td>
                    <code>{scam.target}</code>
                  </td>
                  <td>{scam.reason}</td>
                  <td>{scam.date}</td>
                  <td>
                    <span
                      className={`status-indicator-text ${
                        scam.status === 'Confirmed fraud' ? 'status-text-red' : 'status-text-amber'
                      }`}
                    >
                      {scam.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Privacy and limits */}
      <section className="landing-section" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="section-serif-heading">
          Privacy and limits
        </h2>
        <p className="editorial-prose">
          Your files are hashed in your browser using standard cryptography. Only the cryptographic fingerprint
          is retained, so your raw letter text is never uploaded to any server. HireProof gives an independent risk
          signal based on known patterns and public data, not a legal verdict.
        </p>
      </section>

      {/* 6. Frequently asked questions using native <details> */}
      <section className="landing-section" aria-labelledby="faq-heading">
        <h2 id="faq-heading" className="section-serif-heading">
          Frequently asked questions
        </h2>
        <div className="editorial-faq-list">
          <details className="editorial-details">
            <summary className="editorial-summary">How can you check an offer without reading it?</summary>
            <div className="details-content">
              <p>
                All parsing, domain matching, and text analysis happen directly in your web browser. Only a
                deterministic cryptographic fingerprint (SHA-256) is generated to identify duplicates and check against
                public fraud databases. Your actual offer letter never leaves your machine.
              </p>
            </div>
          </details>

          <details className="editorial-details">
            <summary className="editorial-summary">What does the score mean?</summary>
            <div className="details-content">
              <p>
                Every offer begins with 100 points. We deduct points for identified warning signs—such as unverified
                sender domains, missing contractual clauses, or extreme salary outliers. Critical issues like advance fee
                demands or confirmed fraud records immediately cap the score in the High Risk band (0–39).
              </p>
            </div>
          </details>

          <details className="editorial-details">
            <summary className="editorial-summary">Can a fake offer pass?</summary>
            <div className="details-content">
              <p>
                A high score means the document has authentic corporate contact details and standard clauses, but it is not
                a substitute for due diligence. Scammers who accurately clone letterheads cannot easily spoof official
                corporate email domains; always confirm that communications arrive from the employer&apos;s verified email servers.
              </p>
            </div>
          </details>

          <details className="editorial-details">
            <summary className="editorial-summary">What if my recruiter uses a personal email?</summary>
            <div className="details-content">
              <p>
                Legitimate organizations almost universally issue employment offers from their primary corporate email domain.
                If a recruiter contacts you from a personal webmail address (such as @gmail.com or @yahoo.com), treat it as an
                amber warning and ask them to verify their identity from an official corporate address before providing any documents.
              </p>
            </div>
          </details>
        </div>
      </section>

      {/* 7. Footer */}
      <footer className="landing-footer">
        <div className="footer-content-row">
          <div className="footer-brand-copy">
            <span className="footer-wordmark">HireProof</span>
            <span className="footer-copyright">&copy; {new Date().getFullYear()} HireProof. All rights reserved.</span>
          </div>
          <div className="footer-links">
            <button
              type="button"
              className="footer-nav-link"
              onClick={onOpenScoringModal}
            >
              How scoring works
            </button>
            <span className="footer-sep">/</span>
            <button
              type="button"
              className="footer-nav-link"
              onClick={onOpenPrivacyModal}
            >
              Privacy
            </button>
            <span className="footer-sep">/</span>
            <button
              type="button"
              className="footer-nav-link"
              onClick={onOpenLimitsModal}
            >
              Limitations
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

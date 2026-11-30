/**
 * @file src/components/LandingPage.tsx
 * Editorial, left-aligned landing page for HireProof.
 * Designed to communicate purpose, audience, immediate action, and trust within 5 seconds.
 */

import React from 'react';
import type { BlacklistEntry, FraudReport } from '../types';
import { runVerification } from '../core/detection';
import { extractMetadata } from '../core/extractMetadata';
import { getRuleCopy, getVerdictDisplay } from '../core/ruleCopy';
import { maskPublicEmail } from '../core/blacklist';
import { DEMO_RAW_TEXTS, OFFICIAL_DOMAINS } from '../data/seed';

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
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onCheckOffer,
  onGoToHR,
  onGoToScams,
  onOpenScoringModal,
  onOpenPrivacyModal,
  onOpenLimitsModal,
  blacklistEntries = [],
  fraudReports = [],
}) => {
  // Compute real engine output for the g00gle-hr.com example panel
  const exampleData = React.useMemo(() => {
    const sampleText = DEMO_RAW_TEXTS.lookalikeGoogle;
    const meta = extractMetadata(sampleText);
    const result = runVerification(
      {
        rawText: sampleText,
        offerHash: 'landing-example-preview-hash',
        metadata: meta,
      },
      {
        existingOffers: [],
        officialDomains: OFFICIAL_DOMAINS,
        blacklistEntries: [],
        fraudReports: [],
      }
    );
    const verdictInfo = getVerdictDisplay(result.verdict);
    return { meta, result, verdictInfo };
  }, []);

  // Derive grouped recent scam reports (one row per target, with report count and latest reason)
  const recentScams = React.useMemo(() => {
    const grouped = new Map<
      string,
      { target: string; reason: string; date: string; reportCount: number; status: string }
    >();

    for (const r of fraudReports) {
      const key = r.target.trim().toLowerCase();
      const date = r.timestamp.slice(0, 10);
      const existing = grouped.get(key);
      const isConfirmed = r.status === 'Verified Fraud' || r.status === 'Confirmed fraud';
      if (!existing) {
        grouped.set(key, {
          target: maskPublicEmail(r.target, r.targetType),
          reason: r.reason,
          date,
          reportCount: 1,
          status: isConfirmed ? 'Confirmed fraud' : 'Reported',
        });
      } else {
        existing.reportCount += 1;
        if (date >= existing.date) {
          existing.date = date;
          existing.reason = r.reason;
        }
        if (isConfirmed) {
          existing.status = 'Confirmed fraud';
        }
      }
    }

    for (const b of blacklistEntries) {
      const key = b.target.trim().toLowerCase();
      const existing = grouped.get(key);
      const isConfirmed = b.status === 'Verified Fraud' || b.status === 'Confirmed fraud';
      if (existing) {
        existing.reportCount = Math.max(existing.reportCount, b.reportCount);
        if (isConfirmed) {
          existing.status = 'Confirmed fraud';
        }
      } else {
        grouped.set(key, {
          target: maskPublicEmail(b.target, b.targetType),
          reason: b.reports[0]?.reason || 'Flagged for fraudulent recruitment activity.',
          date: b.lastUpdated.slice(0, 10),
          reportCount: b.reportCount,
          status: isConfirmed ? 'Confirmed fraud' : 'Reported',
        });
      }
    }

    return Array.from(grouped.values()).slice(0, 4);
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
              <button
                type="button"
                className="editorial-text-link"
                onClick={onGoToHR}
              >
                I&apos;m an HR professional verifying an offer
              </button>
            </div>
          </div>

          {/* Right Column: Live Engine Example Result */}
          <div className="hero-right">
            <div className="example-panel" aria-label="Example verification result">
              <div className="example-tag">Example</div>
              <div className="example-header">
                <div className="example-target-info">
                  <span className="example-company">Claimed employer: {exampleData.meta.company || 'Google'}</span>
                  <span className="example-sender">
                    Sender: <code>{exampleData.meta.recruiterEmail || 'hr@g00gle-hr.com'}</code>
                  </span>
                </div>
                <div className="example-verdict-box status-red">
                  <span className="verdict-label">
                    {exampleData.result.verdict === 'High Risk' ? 'High risk' : exampleData.verdictInfo.label}
                  </span>
                  <span className="verdict-score">Score: {exampleData.result.trustScore} / 100</span>
                </div>
              </div>

              <div className="example-divider" />

              <div className="example-findings">
                {exampleData.result.findings.slice(0, 3).map((finding, idx) => {
                  const isConcern = finding.pointsDeducted > 0;
                  const copy = getRuleCopy(finding.ruleId);
                  return (
                    <div
                      key={`${finding.ruleId}-${idx}`}
                      className={`example-finding-row ${isConcern ? 'finding-concern' : 'finding-fine'}`}
                    >
                      <span className={`bullet-indicator ${isConcern ? 'concern-bullet' : 'fine-bullet'}`}>
                        {isConcern ? '✕' : '✓'}
                      </span>
                      <span className="finding-text">{copy.title}</span>
                    </div>
                  );
                })}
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
                    <code>{scam.target}</code>{' '}
                    <span className="text-muted text-sm">
                      ({scam.reportCount} {scam.reportCount === 1 ? 'report' : 'reports'})
                    </span>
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
          Your letter is checked in your browser and never sent to a server. Only a cryptographic fingerprint (SHA-256)
          and the extracted details are kept—your raw letter text is never stored. HireProof gives an independent risk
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
            <summary className="editorial-summary">Does HireProof read my letter?</summary>
            <div className="details-content">
              <p>
                Yes—HireProof reads your letter locally inside your web browser to check the sender email, salary,
                and legal clauses. Your raw letter text is never uploaded or stored; only a deterministic SHA-256
                fingerprint and the extracted details are kept.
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

/**
 * @file src/components/CandidatePortal.tsx
 * Candidate interface for uploading offer letters, running verification,
 * inspecting explainable trust findings, and configuring granular privacy consent.
 */

import React, { useState, useId, useCallback } from 'react';
import type {
  ExpiringLink,
  OfferItem,
  OfferMetadata,
  VerificationContext,
  VerificationResult,
} from '../types';
import { sha256Hex, normalizeOfferText } from '../core/hash';
import { extractMetadata } from '../core/extractMetadata';
import { sanitizeOfferInput } from '../core/sanitize';
import { runVerification } from '../core/detection';
import { DEFAULT_CONSENT_SETTINGS } from '../core/consent';
import { DEMO_SCENARIOS, type DemoScenario } from '../data/seed';
import { TrustBadge } from './TrustBadge';
import { ConsentPanel } from './ConsentPanel';

interface CandidatePortalProps {
  existingOffers: OfferItem[];
  officialDomains: Record<string, string[]>;
  blacklistEntries: VerificationContext['blacklistEntries'];
  fraudReports: VerificationContext['fraudReports'];
  onSaveOffer: (offer: OfferItem) => void;
  onUpdateConsent: (offerId: string, consent: typeof DEFAULT_CONSENT_SETTINGS) => void;
  onCreateLink: (offerId: string, ttlHours: number) => Promise<ExpiringLink>;
}

export const CandidatePortal: React.FC<CandidatePortalProps> = ({
  existingOffers,
  officialDomains,
  blacklistEntries,
  fraudReports,
  onSaveOffer,
  onUpdateConsent,
  onCreateLink,
}) => {
  const [candidateName, setCandidateName] = useState<string>('Aarav Sharma');
  const [rawText, setRawText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileType, setFileType] = useState<'text' | 'pdf'>('text');
  const [offerHash, setOfferHash] = useState<string>('');
  const [pdfNote, setPdfNote] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Editable metadata state
  const [company, setCompany] = useState<string>('');
  const [role, setRole] = useState<string>('');
  const [baseCtcLpa, setBaseCtcLpa] = useState<string>('');
  const [bonusLpa, setBonusLpa] = useState<string>('');
  const [recruiterEmail, setRecruiterEmail] = useState<string>('');
  const [issueDate, setIssueDate] = useState<string>('');

  // Active verified offer state
  const [currentOffer, setCurrentOffer] = useState<OfferItem | null>(null);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);

  const hashInputId = useId();

  // Load predefined demo scenarios for 2-minute judge walkthrough
  const handleLoadDemo = useCallback(
    async (scenario: DemoScenario) => {
      setCandidateName(scenario.candidateName);
      setFileName(scenario.fileName);
      setFileType('text');
      setPdfNote('');

      const cleanText = sanitizeOfferInput(scenario.rawText);
      setRawText(cleanText);

      const normalized = normalizeOfferText(cleanText);
      const computedHash = await sha256Hex(normalized);
      setOfferHash(computedHash);

      // Auto-extract metadata
      const extracted = extractMetadata(cleanText);
      setCompany(extracted.company || '');
      setRole(extracted.role || '');
      setBaseCtcLpa(extracted.baseCtcLpa !== null ? String(extracted.baseCtcLpa) : '');
      setBonusLpa(extracted.bonusLpa !== null ? String(extracted.bonusLpa) : '');
      setRecruiterEmail(extracted.recruiterEmail || '');
      setIssueDate(extracted.issueDate || '');

      setVerificationResult(null);
      setCurrentOffer(null);
    },
    []
  );

  // File upload handler (.txt or .pdf)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setFileName(file.name);

    if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
      // PDF: Hash raw bytes as-is; text extraction out of scope
      setFileType('pdf');
      const buffer = await file.arrayBuffer();
      const rawByteHash = await sha256Hex(buffer);
      setOfferHash(rawByteHash);
      setPdfNote(
        'Note: PDF binary raw bytes have been cryptographically hashed. In accordance with architectural boundaries, PDF text extraction is out of scope. Please paste or verify key fields manually below.'
      );
      setIsProcessing(false);
    } else {
      // Text file
      setFileType('text');
      setPdfNote('');
      const reader = new FileReader();
      reader.onload = async (event) => {
        const text = String(event.target?.result || '');
        const clean = sanitizeOfferInput(text);
        setRawText(clean);

        const normalized = normalizeOfferText(clean);
        const hash = await sha256Hex(normalized);
        setOfferHash(hash);

        const extracted = extractMetadata(clean);
        setCompany(extracted.company || '');
        setRole(extracted.role || '');
        setBaseCtcLpa(extracted.baseCtcLpa !== null ? String(extracted.baseCtcLpa) : '');
        setBonusLpa(extracted.bonusLpa !== null ? String(extracted.bonusLpa) : '');
        setRecruiterEmail(extracted.recruiterEmail || '');
        setIssueDate(extracted.issueDate || '');

        setIsProcessing(false);
      };
      reader.readAsText(file);
    }
  };

  const handleTextChange = async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = sanitizeOfferInput(e.target.value);
    setRawText(val);
    setFileType('text');
    setPdfNote('');

    if (val.trim()) {
      const normalized = normalizeOfferText(val);
      const hash = await sha256Hex(normalized);
      setOfferHash(hash);

      const extracted = extractMetadata(val);
      if (extracted.company) setCompany(extracted.company);
      if (extracted.role) setRole(extracted.role);
      if (extracted.baseCtcLpa !== null) setBaseCtcLpa(String(extracted.baseCtcLpa));
      if (extracted.bonusLpa !== null) setBonusLpa(String(extracted.bonusLpa));
      if (extracted.recruiterEmail) setRecruiterEmail(extracted.recruiterEmail);
      if (extracted.issueDate) setIssueDate(extracted.issueDate);
    } else {
      setOfferHash('');
    }
  };

  const handleRunVerification = async () => {
    if (!offerHash) {
      if (rawText.trim()) {
        const h = await sha256Hex(normalizeOfferText(rawText));
        setOfferHash(h);
      } else {
        return;
      }
    }

    const metadata: OfferMetadata = {
      company: company.trim() || null,
      role: role.trim() || null,
      baseCtcLpa: baseCtcLpa ? parseFloat(baseCtcLpa) : null,
      bonusLpa: bonusLpa ? parseFloat(bonusLpa) : null,
      recruiterEmail: recruiterEmail.trim() || null,
      issueDate: issueDate.trim() || null,
      confidence: {},
    };

    const context: VerificationContext = {
      existingOffers,
      officialDomains,
      blacklistEntries,
      fraudReports,
    };

    const result = runVerification(
      {
        rawText,
        offerHash,
        metadata,
      },
      context
    );

    setVerificationResult(result);

    const newOffer: OfferItem = {
      id: `offer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      candidateName: candidateName.trim() || 'Anonymous Candidate',
      rawText,
      offerHash,
      fileType,
      fileName: fileName || (fileType === 'pdf' ? 'Uploaded_Document.pdf' : 'Pasted_Offer.txt'),
      metadata,
      consent: DEFAULT_CONSENT_SETTINGS,
      verificationResult: result,
      createdAt: new Date().toISOString(),
    };

    setCurrentOffer(newOffer);
    onSaveOffer(newOffer);
  };

  return (
    <div className="candidate-portal" id="panel-candidate" role="tabpanel" aria-labelledby="tab-candidate">
      {/* 2-Minute Demo Scenario Strip */}
      <section className="demo-scenarios-strip" aria-labelledby="demo-strip-title">
        <div className="demo-strip-header">
          <h2 id="demo-strip-title" className="demo-strip-heading">
            ⚡ Quick-Demo Scenarios (PromptWars 2-Minute Walkthrough)
          </h2>
          <span className="demo-strip-tag">Click to populate live verification state</span>
        </div>
        <div className="demo-buttons-grid">
          {DEMO_SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              className="btn-demo-scenario"
              onClick={() => handleLoadDemo(scenario)}
            >
              <span className="scenario-label">{scenario.label}</span>
              <span className="scenario-desc">{scenario.description}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Main Ingestion & Verification Area */}
      <section className="portal-main-section" aria-labelledby="portal-intake-heading">
        <h2 id="portal-intake-heading" className="section-title">
          📥 Offer Intake &amp; Cryptographic Fingerprinting
        </h2>

        <div className="portal-grid">
          {/* Left Column: Input Form */}
          <div className="intake-card">
            <div className="form-group">
              <label htmlFor="candidate-name-input">Candidate Full Name</label>
              <input
                id="candidate-name-input"
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Candidate Name..."
              />
            </div>

            <div className="form-group">
              <label htmlFor="offer-file-upload">Upload Offer Document (.txt or .pdf)</label>
              <input
                id="offer-file-upload"
                type="file"
                accept=".txt,.pdf"
                onChange={handleFileUpload}
              />
            </div>

            {pdfNote && (
              <div className="alert alert-info" role="status">
                <strong>PDF Notice:</strong> {pdfNote}
              </div>
            )}

            <div className="form-group">
              <label htmlFor="raw-offer-text">Or Paste Offer Letter Text</label>
              <textarea
                id="raw-offer-text"
                value={rawText}
                onChange={handleTextChange}
                placeholder="Paste the full offer letter text here..."
                rows={9}
              />
            </div>

            {offerHash && (
              <div className="hash-banner">
                <label htmlFor={hashInputId}>Deterministic SHA-256 Digest:</label>
                <div className="hash-display-row">
                  <input
                    id={hashInputId}
                    type="text"
                    readOnly
                    value={offerHash}
                    className="font-mono hash-input"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Extracted Metadata Verification */}
          <div className="metadata-card">
            <div className="card-header">
              <h3>Extracted Key Parameters</h3>
              <span className="subtext">Auto-detected via heuristics; editable by candidate</span>
            </div>

            <div className="metadata-fields-grid">
              <div className="form-group">
                <label htmlFor="meta-company">Company Name</label>
                <input
                  id="meta-company"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Google India Pvt Ltd"
                />
              </div>

              <div className="form-group">
                <label htmlFor="meta-role">Designation / Role</label>
                <input
                  id="meta-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Software Engineer"
                />
              </div>

              <div className="form-group">
                <label htmlFor="meta-base-ctc">Base CTC (LPA)</label>
                <input
                  id="meta-base-ctc"
                  type="number"
                  step="0.1"
                  value={baseCtcLpa}
                  onChange={(e) => setBaseCtcLpa(e.target.value)}
                  placeholder="e.g. 24"
                />
              </div>

              <div className="form-group">
                <label htmlFor="meta-bonus">Bonus (LPA)</label>
                <input
                  id="meta-bonus"
                  type="number"
                  step="0.1"
                  value={bonusLpa}
                  onChange={(e) => setBonusLpa(e.target.value)}
                  placeholder="e.g. 4"
                />
              </div>

              <div className="form-group">
                <label htmlFor="meta-recruiter-email">Recruiter Email</label>
                <input
                  id="meta-recruiter-email"
                  type="email"
                  value={recruiterEmail}
                  onChange={(e) => setRecruiterEmail(e.target.value)}
                  placeholder="e.g. recruitment@google.com"
                />
              </div>

              <div className="form-group">
                <label htmlFor="meta-issue-date">Issue Date</label>
                <input
                  id="meta-issue-date"
                  type="text"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  placeholder="e.g. 15/03/2026"
                />
              </div>
            </div>

            <div className="verify-action-block">
              <button
                type="button"
                className="btn-primary btn-large w-full"
                onClick={handleRunVerification}
                disabled={isProcessing || (!rawText.trim() && !offerHash)}
              >
                🔍 Run Smart Verification Engine
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Verification Results Section */}
      {verificationResult && (
        <section
          className="verification-results-section"
          aria-labelledby="results-heading"
          aria-live="polite"
        >
          <div className="results-header-row">
            <div>
              <h2 id="results-heading" className="section-title">
                Verification Assessment &amp; Trust Breakdown
              </h2>
              <p className="text-muted">
                Transparent evaluation using multi-tier domain checks, benchmark heuristics, and
                clause analysis.
              </p>
            </div>
            <div className="verdict-banner">
              <TrustBadge status={verificationResult.verdict} size="large" />
            </div>
          </div>

          <div className="results-details-grid">
            {/* Trust Gauge Visual */}
            <div className="trust-gauge-card">
              <h3>Trust Confidence Score</h3>
              <div className="gauge-wrapper">
                <svg
                  className="gauge-svg"
                  viewBox="0 0 160 160"
                  aria-label={`Trust score: ${verificationResult.trustScore} out of 100`}
                >
                  <circle className="gauge-bg" cx="80" cy="80" r="70" />
                  <circle
                    className={`gauge-progress gauge-${verificationResult.verdict.toLowerCase().replace(/\s+/g, '-')}`}
                    cx="80"
                    cy="80"
                    r="70"
                    strokeDasharray={440}
                    strokeDashoffset={440 - (440 * verificationResult.trustScore) / 100}
                  />
                  <text x="80" y="75" className="gauge-text-score" textAnchor="middle">
                    {verificationResult.trustScore}
                  </text>
                  <text x="80" y="98" className="gauge-text-sub" textAnchor="middle">
                    / 100
                  </text>
                </svg>
              </div>

              <div className="score-summary-band">
                <span>Band: </span>
                <strong>{verificationResult.verdict}</strong>
              </div>
            </div>

            {/* Findings List */}
            <div className="findings-card">
              <h3>Explainable Findings ({verificationResult.findings.length})</h3>
              <ul className="findings-list">
                {verificationResult.findings.map((f, idx) => (
                  <li key={`${f.ruleId}-${idx}`} className={`finding-item finding-${f.severity}`}>
                    <div className="finding-top-row">
                      <span className={`finding-severity-pill severity-${f.severity}`}>
                        {f.severity.toUpperCase()}
                      </span>
                      {f.pointsDeducted > 0 ? (
                        <span className="finding-points-deducted">
                          -{f.pointsDeducted} pts
                        </span>
                      ) : (
                        <span className="finding-points-neutral">No deduction</span>
                      )}
                    </div>
                    <p className="finding-message">{f.message}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Granular Privacy Consent Panel for Verified Offer */}
          {currentOffer && (
            <ConsentPanel
              offer={currentOffer}
              onUpdateConsent={(id, c) => {
                onUpdateConsent(id, c);
                setCurrentOffer({ ...currentOffer, consent: c });
              }}
              onCreateLink={onCreateLink}
            />
          )}
        </section>
      )}
    </div>
  );
};

/**
 * @file src/components/CandidatePortal.tsx
 * Three-step candidate verification workflow for HireProof:
 * Step 1: Add your offer letter (paste or upload, local-only processing).
 * Step 2: Check the details we found (editable extracted metadata).
 * Step 3: Your result (plain-language summary, trust gauge, concerns/looks fine, checklist, sharing).
 */

import React, { useState, useId, useCallback, useRef, useEffect } from 'react';
import type {
  ExpiringLink,
  OfferItem,
  OfferMetadata,
  VerificationContext,
  VerificationResult,
} from '../types';
import { sha256Hex, normalizeOfferText } from '../core/hash';
import { extractMetadata } from '../core/extractMetadata';
import { cleanOfferText, MAX_OFFER_TEXT_LENGTH } from '../core/sanitize';
import { runVerification } from '../core/detection';
import { DEFAULT_CONSENT_SETTINGS } from '../core/consent';
import { generateOfferReference } from '../core/reference';
import { getRuleCopy, getVerdictDisplay } from '../core/ruleCopy';
import { DEMO_SCENARIOS, type DemoScenario } from '../data/seed';
import { TrustBadge } from './TrustBadge';
import { ConsentPanel } from './ConsentPanel';
import {
  ShieldIcon,
  CheckIcon,
  AlertTriangleIcon,
  CopyIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
} from './Icons';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

interface CandidatePortalProps {
  existingOffers: OfferItem[];
  officialDomains: Record<string, string[]>;
  blacklistEntries: VerificationContext['blacklistEntries'];
  fraudReports: VerificationContext['fraudReports'];
  onSaveOffer: (offer: OfferItem) => void;
  onUpdateConsent: (offerId: string, consent: typeof DEFAULT_CONSENT_SETTINGS) => void;
  onCreateLink: (offerId: string, ttlHours: number) => Promise<ExpiringLink>;
  isSampleUser?: boolean;
  selectedOfferToView?: OfferItem | null;
  onClearSelectedOffer?: () => void;
}

export const CandidatePortal: React.FC<CandidatePortalProps> = ({
  existingOffers,
  officialDomains,
  blacklistEntries,
  fraudReports,
  onSaveOffer,
  onUpdateConsent,
  onCreateLink,
  isSampleUser = false,
  selectedOfferToView = null,
  onClearSelectedOffer,
}) => {
  // Stepper state: 1: Add letter, 2: Check details, 3: Result
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Stable draft ID and human-friendly reference
  const [draftId, setDraftId] = useState<string>(() => `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const [offerReference, setOfferReference] = useState<string>(() => generateOfferReference());

  const [candidateName, setCandidateName] = useState<string>('Candidate');
  const [rawText, setRawText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileType, setFileType] = useState<'text' | 'pdf'>('text');
  const [offerHash, setOfferHash] = useState<string>('');
  const [pdfNote, setPdfNote] = useState<string>('');
  const [fileError, setFileError] = useState<string>('');
  const [lengthWarning, setLengthWarning] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isSampleSectionOpen, setIsSampleSectionOpen] = useState<boolean>(isSampleUser);

  // Copy buttons feedback
  const [copiedRef, setCopiedRef] = useState<boolean>(false);
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  // Guard async hashing against race conditions
  const hashRequestIdRef = useRef<number>(0);

  // Editable extracted metadata state
  const [company, setCompany] = useState<string>('');
  const [role, setRole] = useState<string>('');
  const [baseCtcLpa, setBaseCtcLpa] = useState<string>('');
  const [bonusLpa, setBonusLpa] = useState<string>('');
  const [recruiterEmail, setRecruiterEmail] = useState<string>('');
  const [issueDate, setIssueDate] = useState<string>('');
  const [joiningDate, setJoiningDate] = useState<string>('');
  const [confidenceMap, setConfidenceMap] = useState<Record<string, number>>({});

  // Active verified offer state
  const [currentOffer, setCurrentOffer] = useState<OfferItem | null>(null);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);

  const hashInputId = useId();

  // If a specific offer was requested to be viewed (e.g. from My Offers)
  useEffect(() => {
    if (selectedOfferToView) {
      setCurrentOffer(selectedOfferToView);
      setVerificationResult(selectedOfferToView.verificationResult);
      setOfferReference(selectedOfferToView.reference || generateOfferReference());
      setDraftId(selectedOfferToView.id);
      setRawText(selectedOfferToView.rawText);
      setCompany(selectedOfferToView.metadata.company || '');
      setRole(selectedOfferToView.metadata.role || '');
      setCandidateName(selectedOfferToView.candidateName);
      setOfferHash(selectedOfferToView.offerHash);
      setStep(3);
    }
  }, [selectedOfferToView]);

  // Compute SHA-256 hash
  const computeAndSetHash = useCallback(async (text: string) => {
    const currentReqId = ++hashRequestIdRef.current;
    if (!text.trim()) {
      setOfferHash('');
      return;
    }
    const normalized = normalizeOfferText(text);
    const hash = await sha256Hex(normalized);
    if (currentReqId === hashRequestIdRef.current) {
      setOfferHash(hash);
    }
  }, []);

  // Handle typing raw text
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const originalText = e.target.value;
    if (originalText.length > MAX_OFFER_TEXT_LENGTH) {
      setLengthWarning(
        `Character limit reached (${MAX_OFFER_TEXT_LENGTH.toLocaleString()} characters). Extra characters were not included.`
      );
    } else {
      setLengthWarning('');
    }

    const safeText = cleanOfferText(originalText);
    setRawText(safeText);
    setFileName('');
    setFileType('text');
    setPdfNote('');
    setFileError('');

    computeAndSetHash(safeText);

    // Live metadata extraction
    const extracted = extractMetadata(safeText);
    setCompany(extracted.company || '');
    setRole(extracted.role || '');
    setBaseCtcLpa(extracted.baseCtcLpa !== null ? String(extracted.baseCtcLpa) : '');
    setBonusLpa(extracted.bonusLpa !== null ? String(extracted.bonusLpa) : '');
    setRecruiterEmail(extracted.recruiterEmail || '');
    setIssueDate(extracted.issueDate || '');
    setJoiningDate(extracted.joiningDate || '');
    setConfidenceMap(extracted.confidence || {});
  };

  // Handle file uploads
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileError('');
    setLengthWarning('');

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (extension !== '.txt' && extension !== '.pdf') {
      setFileError('Please select a .txt or .pdf file.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError('The file exceeds the maximum size limit of 5 MB.');
      e.target.value = '';
      return;
    }

    setFileName(file.name);

    if (extension === '.pdf') {
      setFileType('pdf');
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const buffer = evt.target?.result as ArrayBuffer;
          if (buffer) {
            const currentReqId = ++hashRequestIdRef.current;
            const hash = await sha256Hex(buffer);
            if (currentReqId === hashRequestIdRef.current) {
              setOfferHash(hash);
            }
          }
          setPdfNote(
            'PDF files are hashed directly as raw bytes. Please review and confirm the extracted details below.'
          );
        } catch {
          setFileError('Could not read the PDF file. Please try pasting the text instead.');
        }
      };
      reader.onerror = () => setFileError('Error reading file.');
      reader.readAsArrayBuffer(file);
    } else {
      setFileType('text');
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const text = (evt.target?.result as string) || '';
          if (text.length > MAX_OFFER_TEXT_LENGTH) {
            setLengthWarning(
              `The file was trimmed to the maximum length of ${MAX_OFFER_TEXT_LENGTH.toLocaleString()} characters.`
            );
          }
          const safeText = cleanOfferText(text);
          setRawText(safeText);
          setPdfNote('');

          await computeAndSetHash(safeText);

          const extracted = extractMetadata(safeText);
          setCompany(extracted.company || '');
          setRole(extracted.role || '');
          setBaseCtcLpa(extracted.baseCtcLpa !== null ? String(extracted.baseCtcLpa) : '');
          setBonusLpa(extracted.bonusLpa !== null ? String(extracted.bonusLpa) : '');
          setRecruiterEmail(extracted.recruiterEmail || '');
          setIssueDate(extracted.issueDate || '');
          setJoiningDate(extracted.joiningDate || '');
          setConfidenceMap(extracted.confidence || {});
        } catch {
          setFileError('Error processing text file content.');
        }
      };
      reader.onerror = () => setFileError('Error reading file.');
      reader.readAsText(file);
    }
  };

  // Load a demo scenario
  const handleLoadDemo = useCallback(
    async (scenario: DemoScenario) => {
      const newDraftId = `draft-${Date.now()}-${scenario.id}`;
      setDraftId(newDraftId);
      setCandidateName(scenario.candidateName);
      setFileName(scenario.fileName);
      setFileType('text');
      setPdfNote('');
      setFileError('');
      setLengthWarning('');
      setRawText(scenario.rawText);

      await computeAndSetHash(scenario.rawText);

      const extracted = extractMetadata(scenario.rawText);
      setCompany(extracted.company || '');
      setRole(extracted.role || '');
      setBaseCtcLpa(extracted.baseCtcLpa !== null ? String(extracted.baseCtcLpa) : '');
      setBonusLpa(extracted.bonusLpa !== null ? String(extracted.bonusLpa) : '');
      setRecruiterEmail(extracted.recruiterEmail || '');
      setIssueDate(extracted.issueDate || '');
      setJoiningDate(extracted.joiningDate || '');
      setConfidenceMap(extracted.confidence || {});
    },
    [computeAndSetHash]
  );

  // Run the verification engine and progress to Step 3
  const handleRunVerification = async () => {
    if (!rawText.trim() && !offerHash) return;

    setIsProcessing(true);
    try {
      const parsedBase = baseCtcLpa ? parseFloat(baseCtcLpa) : null;
      const parsedBonus = bonusLpa ? parseFloat(bonusLpa) : null;

      const refinedMetadata: OfferMetadata = {
        company: company.trim() || null,
        role: role.trim() || null,
        baseCtcLpa: parsedBase !== null && !isNaN(parsedBase) ? parsedBase : null,
        bonusLpa: parsedBonus !== null && !isNaN(parsedBonus) ? parsedBonus : null,
        recruiterEmail: recruiterEmail.trim() || null,
        issueDate: issueDate.trim() || null,
        joiningDate: joiningDate.trim() || null,
        confidence: confidenceMap,
      };

      const effectiveHash = offerHash || (await sha256Hex(normalizeOfferText(rawText)));

      const context: VerificationContext = {
        existingOffers,
        officialDomains,
        blacklistEntries,
        fraudReports,
        joiningDateCandidate: joiningDate.trim() || null,
      };

      const result = runVerification(
        {
          rawText,
          offerHash: effectiveHash,
          metadata: refinedMetadata,
          offerId: draftId,
        },
        context
      );

      const offerItem: OfferItem = {
        id: draftId,
        reference: offerReference,
        candidateName: candidateName.trim() || 'Candidate',
        rawText,
        offerHash: effectiveHash,
        fileType,
        fileName: fileName || (fileType === 'pdf' ? 'Uploaded_Document.pdf' : 'Pasted_Offer.txt'),
        metadata: refinedMetadata,
        consent: currentOffer?.consent || DEFAULT_CONSENT_SETTINGS,
        verificationResult: result,
        createdAt: currentOffer?.createdAt || new Date().toISOString(),
      };

      setCurrentOffer(offerItem);
      setVerificationResult(result);
      onSaveOffer(offerItem);
      setStep(3);
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = (text: string, type: 'ref' | 'hash') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        if (type === 'ref') {
          setCopiedRef(true);
          setTimeout(() => setCopiedRef(false), 2000);
        } else {
          setCopiedHash(true);
          setTimeout(() => setCopiedHash(false), 2000);
        }
      });
    }
  };

  const handleStartFresh = () => {
    if (onClearSelectedOffer) onClearSelectedOffer();
    setStep(1);
    setRawText('');
    setFileName('');
    setOfferHash('');
    setCurrentOffer(null);
    setVerificationResult(null);
    setDraftId(`draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    setOfferReference(generateOfferReference());
  };

  // Group findings into Concerns and Looks fine
  const concerns = verificationResult
    ? verificationResult.findings.filter((f) => f.pointsDeducted > 0)
    : [];
  const positiveFindings = verificationResult
    ? verificationResult.findings.filter((f) => f.pointsDeducted === 0)
    : [];

  const verdictDisplay = verificationResult
    ? getVerdictDisplay(verificationResult.verdict)
    : null;

  return (
    <div className="candidate-portal-wrapper">
      {/* Three-Step Stepper Navigation */}
      <nav className="stepper-nav" aria-label="Verification progress">
        <ol className="stepper-list">
          <li className={`stepper-item ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => setStep(1)}
              aria-current={step === 1 ? 'step' : undefined}
            >
              <span className="step-number">{step > 1 ? <CheckIcon size={14} /> : '1'}</span>
              <span className="step-text">
                <span className="step-label">Step 1</span>
                <span className="step-title">Add your offer letter</span>
              </span>
            </button>
          </li>

          <li className={`stepper-item ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                if (rawText.trim() || offerHash) setStep(2);
              }}
              disabled={!rawText.trim() && !offerHash}
              aria-current={step === 2 ? 'step' : undefined}
            >
              <span className="step-number">{step > 2 ? <CheckIcon size={14} /> : '2'}</span>
              <span className="step-text">
                <span className="step-label">Step 2</span>
                <span className="step-title">Check the details</span>
              </span>
            </button>
          </li>

          <li className={`stepper-item ${step === 3 ? 'active' : ''}`}>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                if (verificationResult) setStep(3);
              }}
              disabled={!verificationResult}
              aria-current={step === 3 ? 'step' : undefined}
            >
              <span className="step-number">3</span>
              <span className="step-text">
                <span className="step-label">Step 3</span>
                <span className="step-title">Your result</span>
              </span>
            </button>
          </li>
        </ol>
      </nav>

      {/* STEP 1: Add your offer letter */}
      {step === 1 && (
        <section className="step-card" aria-labelledby="step1-heading">
          <div className="section-header">
            <h2 id="step1-heading" className="section-title">Step 1: Add your offer letter</h2>
            <p className="section-subtext">
              Paste the text of your offer letter or upload a .txt or .pdf document. Your file stays on this device and only an anonymous fingerprint is kept.
            </p>
          </div>

          {/* Privacy Note */}
          <div className="privacy-callout">
            <ShieldIcon size={18} />
            <span>
              <strong>Local privacy guarantee:</strong> Your document is analyzed in your browser. We never transmit or store your raw document text or recruiter email addresses.
            </span>
          </div>

          <div className="portal-grid">
            {/* File Intake Column */}
            <div className="intake-card">
              <div className="form-group">
                <label htmlFor="file-upload">Upload an offer file (.txt or .pdf, up to 5 MB)</label>
                <input
                  id="file-upload"
                  type="file"
                  accept=".txt,.pdf"
                  onChange={handleFileUpload}
                  className="file-input"
                />
                {fileError && <p className="field-error" role="alert">{fileError}</p>}
                {fileName && (
                  <p className="file-success">
                    <CheckIcon size={14} /> Loaded: <strong>{fileName}</strong>
                  </p>
                )}
                {pdfNote && <p className="field-hint">{pdfNote}</p>}
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label htmlFor="offer-text-input">Or paste your offer letter text</label>
                  <span className="char-count">
                    {rawText.length.toLocaleString()} / {MAX_OFFER_TEXT_LENGTH.toLocaleString()} characters
                  </span>
                </div>
                <textarea
                  id="offer-text-input"
                  rows={14}
                  value={rawText}
                  onChange={handleTextChange}
                  placeholder="Paste the complete text of your offer letter here..."
                  className="offer-textarea"
                />
                {lengthWarning && <p className="field-warning" role="alert">{lengthWarning}</p>}
              </div>

              {offerHash && (
                <div className="hash-banner">
                  <label htmlFor={hashInputId}>Deterministic document fingerprint (SHA-256):</label>
                  <input
                    id={hashInputId}
                    type="text"
                    readOnly
                    value={offerHash}
                    className="hash-input font-mono"
                  />
                </div>
              )}
            </div>

            {/* Quick Demo Scenarios Accordion */}
            <div className="sample-scenarios-sidebar">
              <button
                type="button"
                className="sample-accordion-toggle"
                onClick={() => setIsSampleSectionOpen(!isSampleSectionOpen)}
                aria-expanded={isSampleSectionOpen}
              >
                <span>Try a sample offer letter (sample data)</span>
                <span>{isSampleSectionOpen ? '▲' : '▼'}</span>
              </button>

              {isSampleSectionOpen && (
                <div className="sample-scenarios-list">
                  <p className="text-muted text-sm" style={{ marginBottom: '0.75rem' }}>
                    Select a pre-configured scenario to evaluate the detection engine:
                  </p>
                  {DEMO_SCENARIOS.map((scenario) => (
                    <button
                      key={scenario.id}
                      type="button"
                      className="demo-scenario-card"
                      onClick={() => handleLoadDemo(scenario)}
                    >
                      <div className="demo-card-title">{scenario.label}</div>
                      <p className="demo-card-desc">{scenario.description}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="step-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={!rawText.trim() && !offerHash}
              onClick={() => setStep(2)}
            >
              Next: Check details found <ArrowRightIcon size={16} />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Check the details we found */}
      {step === 2 && (
        <section className="step-card" aria-labelledby="step2-heading">
          <div className="section-header">
            <h2 id="step2-heading" className="section-title">Step 2: Check the details we found</h2>
            <p className="section-subtext">
              Review the information extracted from your offer letter. You can correct any field before running verification.
            </p>
          </div>

          <div className="metadata-form-grid">
            <div className="form-group">
              <label htmlFor="meta-company">Company name</label>
              <input
                id="meta-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Google India Pvt Ltd"
              />
            </div>

            <div className="form-group">
              <label htmlFor="meta-role">Designation or job title</label>
              <input
                id="meta-role"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Software Engineer"
              />
            </div>

            <div className="form-group">
              <label htmlFor="meta-ctc">Base CTC (LPA)</label>
              <input
                id="meta-ctc"
                type="number"
                step="0.1"
                value={baseCtcLpa}
                onChange={(e) => setBaseCtcLpa(e.target.value)}
                placeholder="e.g. 18.5"
              />
            </div>

            <div className="form-group">
              <label htmlFor="meta-bonus">Bonus or performance incentives (LPA)</label>
              <input
                id="meta-bonus"
                type="number"
                step="0.1"
                value={bonusLpa}
                onChange={(e) => setBonusLpa(e.target.value)}
                placeholder="e.g. 2.5"
              />
            </div>

            <div className="form-group">
              <label htmlFor="meta-email">Recruiter email address</label>
              <input
                id="meta-email"
                type="email"
                value={recruiterEmail}
                onChange={(e) => setRecruiterEmail(e.target.value)}
                placeholder="e.g. recruiter@company.com"
              />
            </div>

            <div className="form-group">
              <label htmlFor="meta-issue-date">Offer issue date</label>
              <input
                id="meta-issue-date"
                type="text"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                placeholder="DD/MM/YYYY"
              />
            </div>

            <div className="form-group">
              <label htmlFor="meta-joining-date">Joining date</label>
              <input
                id="meta-joining-date"
                type="text"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                placeholder="DD/MM/YYYY"
              />
            </div>
          </div>

          <div className="step-actions split">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setStep(1)}
            >
              <ArrowLeftIcon size={16} /> Back to document
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleRunVerification}
              disabled={isProcessing}
            >
              {isProcessing ? 'Verifying offer...' : 'Run Smart Verification Engine'}
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Your result */}
      {step === 3 && verificationResult && currentOffer && (
        <section className="step-card" aria-labelledby="step3-heading">
          <div className="results-banner-card">
            <div className="results-banner-header">
              <div>
                <span className="results-kicker">Verification summary</span>
                <h2 id="step3-heading" className="results-headline">
                  {verdictDisplay?.label}
                </h2>
                <p className="results-summary-text">
                  {verdictDisplay?.description}
                </p>
              </div>
              <TrustBadge status={verificationResult.verdict} size="large" />
            </div>

            {/* Reference and Fingerprint Identifiers */}
            <div className="identifiers-box">
              <div className="identifier-row">
                <span className="identifier-label">Offer ID:</span>
                <span className="identifier-val font-mono font-bold">{currentOffer.reference || currentOffer.id}</span>
                <button
                  type="button"
                  className="copy-btn"
                  onClick={() => copyToClipboard(currentOffer.reference || currentOffer.id, 'ref')}
                  aria-label="Copy reference"
                >
                  {copiedRef ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                  <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="identifier-row">
                <span className="identifier-label">Full SHA-256 Fingerprint:</span>
                <span className="identifier-val font-mono hash-display">{currentOffer.offerHash}</span>
                <button
                  type="button"
                  className="copy-btn"
                  onClick={() => copyToClipboard(currentOffer.offerHash, 'hash')}
                  aria-label="Copy SHA-256 fingerprint"
                >
                  {copiedHash ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                  <span>{copiedHash ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="results-details-grid">
            {/* Trust Gauge Visual */}
            <div className="trust-gauge-card">
              <h3>Trust score</h3>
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
                <span>Assessment: </span>
                <strong>{verdictDisplay?.label}</strong>
              </div>
            </div>

            {/* Structured Findings: Concerns & Looks fine */}
            <div className="findings-container">
              {concerns.length > 0 && (
                <div className="findings-group">
                  <h3 className="findings-group-title concerns">
                    <AlertTriangleIcon size={18} />
                    <span>Concerns to review ({concerns.length})</span>
                  </h3>
                  <ul className="findings-list">
                    {concerns.map((f, i) => {
                      const copy = getRuleCopy(f.ruleId);
                      return (
                        <li key={`concern-${i}`} className="finding-item concern">
                          <div className="finding-header">
                            <span className="finding-title">{copy.title}</span>
                            <span className="finding-impact negative">
                              Lowered your trust score by {f.pointsDeducted}
                            </span>
                          </div>
                          <p className="finding-explanation">{copy.explanation}</p>
                          <div className="finding-next-step">
                            <strong>Recommended next step:</strong> {copy.nextStep}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {positiveFindings.length > 0 && (
                <div className="findings-group">
                  <h3 className="findings-group-title positive">
                    <CheckIcon size={18} />
                    <span>Looks fine ({positiveFindings.length})</span>
                  </h3>
                  <ul className="findings-list">
                    {positiveFindings.map((f, i) => {
                      const copy = getRuleCopy(f.ruleId);
                      return (
                        <li key={`positive-${i}`} className="finding-item positive">
                          <div className="finding-header">
                            <span className="finding-title">{copy.title}</span>
                            <span className="finding-impact neutral">No deduction</span>
                          </div>
                          <p className="finding-explanation">{copy.explanation}</p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Action Checklist */}
          <div className="checklist-card">
            <h3>Suggested next steps</h3>
            <ul className="action-checklist">
              {verificationResult.verdict === 'High Risk' ? (
                <>
                  <li>Do not pay any application fees, equipment charges, or security deposits.</li>
                  <li>Do not share government identification documents, passports, or banking numbers.</li>
                  <li>Contact the verified employer directly through their official public website.</li>
                </>
              ) : verificationResult.verdict === 'Caution' ? (
                <>
                  <li>Ask the recruiter to email you from their official corporate domain.</li>
                  <li>Request formal written documentation for any missing contractual terms.</li>
                  <li>Compare the salary package against regional compensation benchmarks below.</li>
                </>
              ) : (
                <>
                  <li>Review the full legal offer terms before signing.</li>
                  <li>Confirm notice period and joining date timelines with your current employer.</li>
                  <li>Use the sharing settings below if you need to share a masked copy with third parties.</li>
                </>
              )}
            </ul>
          </div>

          {/* Privacy & Sharing Settings */}
          <ConsentPanel
            offer={currentOffer}
            onUpdateConsent={(id, c) => {
              onUpdateConsent(id, c);
              setCurrentOffer({ ...currentOffer, consent: c });
            }}
            onCreateLink={onCreateLink}
          />

          <div className="step-actions split" style={{ marginTop: '2rem' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setStep(2)}
            >
              <ArrowLeftIcon size={16} /> Edit details
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleStartFresh}
            >
              Verify another offer
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

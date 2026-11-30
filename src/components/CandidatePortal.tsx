/**
 * @file src/components/CandidatePortal.tsx
 * Calm, single-purpose check screen for HireProof.
 * Implements progressive disclosure:
 *  - State 1: ONLY heading, privacy note, textarea, file upload, and quiet "Use a sample letter" menu.
 *  - State 2 (upon text/file entry): "Here's what we found. Correct anything that's wrong:" metadata inputs and "Check this offer" button.
 *  - State 3 (upon verification): Leading single-sentence verdict, score, "What worries us", "What looks fine",
 *             "What to do next" checklist, HP-XXXX-XXXX reference code with copy, and anonymous proof sharing.
 */

import React, { useState, useId, useCallback, useRef, useEffect } from 'react';
import type {
  CompanyRegistryEntry,
  ExpiringLink,
  OfferItem,
  OfferMetadata,
  VerificationContext,
  VerificationResult,
} from '../types';
import { sha256Hex, normalizeOfferText } from '../core/hash';
import { extractMetadata, resolveCandidateName } from '../core/extractMetadata';
import { cleanOfferText, MAX_OFFER_TEXT_LENGTH } from '../core/sanitize';
import { runVerification, getLeadingVerdictSentence } from '../core/detection';
import { DEFAULT_CONSENT_SETTINGS } from '../core/consent';
import { generateOfferReference } from '../core/reference';
import { getRuleCopy, getVerdictDisplay, UNABLE_TO_CHECK_ITEMS } from '../core/ruleCopy';
import { extractTextFromPdfBytes } from '../core/pdfExtract';
import { computeWordShingles } from '../core/shingles';
import { DEMO_SCENARIOS, type DemoScenario } from '../data/seed';
import { ConsentPanel } from './ConsentPanel';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

interface CandidatePortalProps {
  existingOffers: OfferItem[];
  officialDomains: Record<string, string[]>;
  blacklistEntries: VerificationContext['blacklistEntries'];
  fraudReports: VerificationContext['fraudReports'];
  companyRegistry?: CompanyRegistryEntry[];
  onSaveOffer: (offer: OfferItem) => void;
  onUpdateConsent: (offerId: string, consent: typeof DEFAULT_CONSENT_SETTINGS) => void;
  onCreateLink: (offerId: string, ttlHours: number) => Promise<ExpiringLink>;
  isSampleUser?: boolean;
  userDisplayName?: string | null;
  selectedOfferToView?: OfferItem | null;
  onClearSelectedOffer?: () => void;
}

export const CandidatePortal: React.FC<CandidatePortalProps> = ({
  existingOffers,
  officialDomains,
  blacklistEntries,
  fraudReports,
  companyRegistry = [],
  onSaveOffer,
  onUpdateConsent,
  onCreateLink,
  isSampleUser = false,
  userDisplayName = null,
  selectedOfferToView = null,
  onClearSelectedOffer,
}) => {
  // Stable draft ID and human-friendly reference
  const [draftId, setDraftId] = useState<string>(
    () => `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const [offerReference, setOfferReference] = useState<string>(() => generateOfferReference());

  const [candidateName, setCandidateName] = useState<string>(() =>
    resolveCandidateName(null, userDisplayName)
  );
  const [rawText, setRawText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileType, setFileType] = useState<'text' | 'pdf'>('text');
  const [offerHash, setOfferHash] = useState<string>('');
  const [pdfNote, setPdfNote] = useState<string>('');
  const [fileError, setFileError] = useState<string>('');
  const [lengthWarning, setLengthWarning] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Sample letters dropdown/menu toggle
  const [isSampleMenuOpen, setIsSampleMenuOpen] = useState<boolean>(isSampleUser);

  // Drag-and-drop state
  const [isDragging, setIsDragging] = useState<boolean>(false);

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

  // State mode: if verified offer exists, display results (State 3)
  const [isVerified, setIsVerified] = useState<boolean>(false);

  const hashInputId = useId();

  // If a specific offer was requested to be viewed (e.g. from My Offers)
  useEffect(() => {
    if (selectedOfferToView) {
      setCurrentOffer(selectedOfferToView);
      setVerificationResult(selectedOfferToView.verificationResult);
      setOfferReference(selectedOfferToView.reference || generateOfferReference());
      setDraftId(selectedOfferToView.id);
      setRawText('');
      setCompany(selectedOfferToView.metadata.company || '');
      setRole(selectedOfferToView.metadata.role || '');
      setCandidateName(
        resolveCandidateName(
          selectedOfferToView.metadata.candidateName || selectedOfferToView.candidateName,
          userDisplayName
        )
      );
      setOfferHash(selectedOfferToView.offerHash);
      setIsVerified(true);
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

  // Update extracted metadata from text
  const updateExtractedDetails = (text: string) => {
    const extracted = extractMetadata(text);
    setCandidateName(resolveCandidateName(extracted.candidateName, userDisplayName));
    setCompany(extracted.company || '');
    setRole(extracted.role || '');
    setBaseCtcLpa(extracted.baseCtcLpa !== null ? String(extracted.baseCtcLpa) : '');
    setBonusLpa(extracted.bonusLpa !== null ? String(extracted.bonusLpa) : '');
    setRecruiterEmail(extracted.recruiterEmail || '');
    setIssueDate(extracted.issueDate || '');
    setJoiningDate(extracted.joiningDate || '');
    setConfidenceMap(extracted.confidence || {});
  };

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
    setIsVerified(false);

    computeAndSetHash(safeText);
    updateExtractedDetails(safeText);
  };

  // Process uploaded file
  const processFile = (file: File) => {
    setFileError('');
    setLengthWarning('');
    setIsVerified(false);

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (extension !== '.txt' && extension !== '.pdf') {
      setFileError('Please select a .txt or .pdf file.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError('The file exceeds the maximum size limit of 5 MB.');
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
            const extractedPdf = await extractTextFromPdfBytes(buffer);
            if (extractedPdf.isScanned || !extractedPdf.text.trim()) {
              setRawText('');
              setPdfNote(
                'This PDF looks like a scan with no selectable text. Please paste the offer letter text above before verifying.'
              );
            } else {
              const safeText = cleanOfferText(extractedPdf.text);
              setRawText(safeText);
              updateExtractedDetails(safeText);
              setPdfNote(
                `Extracted text from ${extractedPdf.pagesProcessed} of ${extractedPdf.pageCount} PDF page(s) locally. Raw PDF bytes were hashed.`
              );
            }
          }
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
          updateExtractedDetails(safeText);
        } catch {
          setFileError('Error processing text file content.');
        }
      };
      reader.onerror = () => setFileError('Error reading file.');
      reader.readAsText(file);
    }
  };

  // Handle standard file picker input
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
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
      setIsVerified(false);
      setIsSampleMenuOpen(false);

      await computeAndSetHash(scenario.rawText);
      updateExtractedDetails(scenario.rawText);
    },
    [computeAndSetHash]
  );

  // Run the verification engine and transition to State 3
  const handleRunVerification = async () => {
    if (!rawText.trim()) {
      setFileError(
        'Please paste the offer letter text before verifying. Document hashing alone cannot inspect sender, salary, or clauses.'
      );
      return;
    }

    setFileError('');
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
        companyRegistry,
        joiningDateCandidate: joiningDate.trim() || null,
      };

      const result = runVerification(
        {
          rawText,
          offerHash: effectiveHash,
          metadata: refinedMetadata,
          offerId: draftId,
          reference: offerReference,
        },
        context
      );

      const offerItem: OfferItem = {
        id: draftId,
        reference: offerReference,
        candidateName: resolveCandidateName(candidateName, userDisplayName),
        offerHash: effectiveHash,
        shingleHashes: computeWordShingles(rawText),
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
      setIsVerified(true);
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
    setIsVerified(false);
    setRawText('');
    setFileName('');
    setOfferHash('');
    setCurrentOffer(null);
    setVerificationResult(null);
    setCompany('');
    setRole('');
    setBaseCtcLpa('');
    setBonusLpa('');
    setRecruiterEmail('');
    setIssueDate('');
    setJoiningDate('');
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

  // Has input been entered or loaded?
  const hasInput = Boolean(rawText.trim() || fileName || offerHash);

  return (
    <div className="check-screen-container">
      {/* ============================================================== */}
      {/* STATE 3: RESULTS (Display when offer has been verified)       */}
      {/* ============================================================== */}
      {isVerified && verificationResult && currentOffer ? (
        <section className="results-view" aria-labelledby="results-lead-heading">
          {/* Leading single-sentence summary */}
          <div className="verdict-banner">
            <h1 id="results-lead-heading" className="verdict-lead-sentence">
              {getLeadingVerdictSentence(verificationResult, currentOffer.metadata)}
            </h1>

            <div className="verdict-summary-row">
              <div className="verdict-score-block">
                <span className="verdict-score-label">Score</span>
                <span className="verdict-score-value">
                  {verificationResult.trustScore} <span className="score-denominator">/ 100</span>
                </span>
              </div>

              <div
                className={`verdict-pill-badge ${
                  verificationResult.verdict === 'High Risk'
                    ? 'status-badge-red'
                    : verificationResult.verdict === 'Caution'
                    ? 'status-badge-amber'
                    : 'status-badge-green'
                }`}
              >
                {verdictDisplay?.label}
              </div>
            </div>
          </div>

          {verificationResult.findings.some((f) => f.ruleId === 'FIELD_EDITED') && (
            <div className="alert alert-info" role="status">
              <span>
                {verificationResult.findings.some(
                  (f) => f.ruleId === 'FIELD_EDITED' && f.message.includes('sender email')
                )
                  ? 'You changed the sender email. We still checked the one in the letter.'
                  : 'You changed one or more extracted details. We still checked the values in the letter.'}
              </span>
            </div>
          )}

          {/* Reference code and SHA-256 fingerprint identifiers */}
          <div className="identifiers-strip">
            <div className="identifier-item">
              <span className="identifier-label">Reference code</span>
              <div className="identifier-value-row">
                <code className="identifier-code">{currentOffer.reference || currentOffer.id}</code>
                <button
                  type="button"
                  className="editorial-copy-btn"
                  onClick={() => copyToClipboard(currentOffer.reference || currentOffer.id, 'ref')}
                  aria-label="Copy reference code"
                >
                  {copiedRef ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="identifier-item">
              <span className="identifier-label">SHA-256 fingerprint</span>
              <div className="identifier-value-row">
                <code className="identifier-code identifier-hash">{currentOffer.offerHash}</code>
                <button
                  type="button"
                  className="editorial-copy-btn"
                  onClick={() => copyToClipboard(currentOffer.offerHash, 'hash')}
                  aria-label="Copy SHA-256 fingerprint"
                >
                  {copiedHash ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>

          {/* Grouped findings: What worries us & What looks fine */}
          <div className="findings-section">
            {concerns.length > 0 && (
              <div className="findings-group">
                <h2 className="findings-heading worries-heading">
                  What worries us ({concerns.length})
                </h2>
                <ul className="findings-editorial-list">
                  {concerns.map((f, i) => {
                    const copy = getRuleCopy(f.ruleId);
                    return (
                      <li key={`concern-${i}`} className="finding-row concern-row">
                        <div className="finding-header-row">
                          <span className="finding-name">{copy.title}</span>
                          <span className="finding-penalty">-{f.pointsDeducted} pts</span>
                        </div>
                        <p className="finding-explanation">{copy.explanation}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {positiveFindings.length > 0 && (
              <div className="findings-group">
                <h2 className="findings-heading fine-heading">
                  What looks fine ({positiveFindings.length})
                </h2>
                <ul className="findings-editorial-list">
                  {positiveFindings.map((f, i) => {
                    const copy = getRuleCopy(f.ruleId);
                    return (
                      <li key={`fine-${i}`} className="finding-row fine-row">
                        <div className="finding-header-row">
                          <span className="finding-name">{copy.title}</span>
                          <span className="finding-ok">No issues</span>
                        </div>
                        <p className="finding-explanation">{copy.explanation}</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* What we could not check */}
          <div className="next-steps-section" aria-labelledby="unable-to-check-heading">
            <h2 id="unable-to-check-heading" className="next-steps-heading">
              What we could not check
            </h2>
            <p className="field-hint" style={{ marginBottom: '0.5rem' }}>
              Company confirmation status:{' '}
              <strong>
                {currentOffer.hrApproval &&
                !currentOffer.hrApproval.isSampleSignature &&
                (!currentOffer.metadata.company ||
                  currentOffer.hrApproval.approvedByCompany?.toLowerCase() ===
                    currentOffer.metadata.company.toLowerCase())
                  ? 'Confirmed by the company'
                  : 'No confirmation from the company yet'}
              </strong>
            </p>
            <ul className="next-steps-list">
              {UNABLE_TO_CHECK_ITEMS.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
            <p className="field-hint" style={{ marginTop: '0.5rem' }}>
              Only an official HR signature means &ldquo;Confirmed by the company&rdquo;.
            </p>
          </div>

          {/* Practical checklist: What to do next */}
          <div className="next-steps-section">
            <h2 className="next-steps-heading">What to do next</h2>
            <ul className="next-steps-list">
              {verificationResult.verdict === 'High Risk' ? (
                <>
                  <li>Email the company at their verified domain to confirm if the recruiter actually works there.</li>
                  <li>Do not pay any application fees, equipment charges, or security deposits.</li>
                  <li>Do not share government identification documents, passports, or banking numbers.</li>
                </>
              ) : verificationResult.verdict === 'Caution' ? (
                <>
                  <li>Request a revised letter containing any missing contractual terms or salary annexures.</li>
                  <li>Ask the recruiter to email you from their official corporate domain rather than personal webmail.</li>
                  <li>Verify salary expectations and designation against regional industry benchmarks.</li>
                </>
              ) : (
                <>
                  <li>Review the full legal offer terms and standard clauses before signing.</li>
                  <li>Confirm notice period and joining date timelines with your current employer.</li>
                  <li>Share proof with your recruiter without exposing your name if needed.</li>
                </>
              )}
            </ul>
          </div>

          {/* Privacy & Sharing Settings (Masking & Expiring Links) */}
          <div className="sharing-section">
            <ConsentPanel
              offer={currentOffer}
              userDisplayName={userDisplayName}
              onUpdateConsent={(id, c) => {
                onUpdateConsent(id, c);
                setCurrentOffer({ ...currentOffer, consent: c });
              }}
              onCreateLink={onCreateLink}
            />
          </div>

          {/* Action links */}
          <div className="results-actions">
            <button
              type="button"
              className="editorial-text-link"
              onClick={() => setIsVerified(false)}
            >
              &larr; Edit details
            </button>
            <button
              type="button"
              className="btn-editorial-primary"
              onClick={handleStartFresh}
            >
              Check another offer
            </button>
          </div>
        </section>
      ) : (
        /* ============================================================== */
        /* STATES 1 & 2: INTAKE & PROGRESSIVE METADATA REVIEW             */
        /* ============================================================== */
        <section className="check-intake-view" aria-labelledby="intake-heading">
          {/* Header & Privacy Note */}
          <div className="intake-header">
            <h1 id="intake-heading" className="check-title">
              Paste your offer letter
            </h1>
            <p className="check-privacy-note">
              Your letter is checked locally in your browser. Raw text is never sent to a server or stored—only a SHA-256 fingerprint and extracted details are saved.
            </p>
          </div>

          {/* Big Textarea & File Intake */}
          <div
            className={`intake-box ${isDragging ? 'is-dragging' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <textarea
              id="offer-text-input"
              rows={12}
              value={rawText}
              onChange={handleTextChange}
              placeholder="Paste the complete text of your offer letter here..."
              className="editorial-textarea"
              aria-label="Offer letter text"
            />

            {lengthWarning && <p className="field-warning" role="alert">{lengthWarning}</p>}

            <div className="intake-footer-row">
              <div className="file-upload-block">
                <label htmlFor="file-upload" className="file-upload-label">
                  <span>or drop a PDF/TXT</span>
                  <input
                    id="file-upload"
                    type="file"
                    accept=".txt,.pdf"
                    onChange={handleFileUpload}
                    className="file-hidden-input"
                  />
                </label>
                {fileName && <span className="file-loaded-chip">Loaded: {fileName}</span>}
                {fileError && <span className="field-error">{fileError}</span>}
                {pdfNote && <span className="field-hint">{pdfNote}</span>}
              </div>

              {/* Quiet "Use a sample letter" menu toggle */}
              <div className="sample-letter-control">
                <button
                  type="button"
                  className="editorial-text-link sample-menu-toggle"
                  onClick={() => setIsSampleMenuOpen(!isSampleMenuOpen)}
                  aria-expanded={isSampleMenuOpen}
                >
                  {isSampleMenuOpen ? 'Hide sample letters' : 'Use a sample letter'}
                </button>
              </div>
            </div>

            {/* Quiet Sample Letters Menu */}
            {isSampleMenuOpen && (
              <div className="sample-menu-dropdown" role="region" aria-label="Sample offer letters">
                <p className="sample-menu-title">Select a sample case to evaluate:</p>
                <div className="sample-options-grid">
                  {DEMO_SCENARIOS.map((scenario) => (
                    <button
                      key={scenario.id}
                      type="button"
                      className="sample-case-option"
                      onClick={() => handleLoadDemo(scenario)}
                    >
                      <strong className="sample-case-label">{scenario.label}</strong>
                      <span className="sample-case-desc">{scenario.description}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* STATE 2: METADATA REVIEW (Revealed ONLY after text is entered) */}
          {/* ============================================================== */}
          {hasInput && (
            <div className="metadata-review-block">
              <div className="metadata-review-header">
                <h2 className="metadata-heading">
                  Here&apos;s what we found. Correct anything that&apos;s wrong:
                </h2>
              </div>

              <div className="metadata-inputs-grid">
                <div className="meta-field-group">
                  <label htmlFor="meta-company">Company</label>
                  <input
                    id="meta-company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Google India Pvt Ltd"
                    className="editorial-input"
                  />
                </div>

                <div className="meta-field-group">
                  <label htmlFor="meta-role">Role</label>
                  <input
                    id="meta-role"
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Software Engineer"
                    className="editorial-input"
                  />
                </div>

                <div className="meta-field-group">
                  <label htmlFor="meta-ctc">Salary (LPA)</label>
                  <input
                    id="meta-ctc"
                    type="number"
                    step="0.1"
                    value={baseCtcLpa}
                    onChange={(e) => setBaseCtcLpa(e.target.value)}
                    placeholder="e.g. 24"
                    className="editorial-input"
                  />
                </div>

                <div className="meta-field-group">
                  <label htmlFor="meta-email">Sender email</label>
                  <input
                    id="meta-email"
                    type="email"
                    value={recruiterEmail}
                    onChange={(e) => setRecruiterEmail(e.target.value)}
                    placeholder="recruiter@company.com"
                    className="editorial-input"
                  />
                </div>
              </div>

              {offerHash && (
                <div className="hash-preview-row">
                  <label htmlFor={hashInputId}>Deterministic document fingerprint (SHA-256):</label>
                  <input
                    id={hashInputId}
                    type="text"
                    readOnly
                    value={offerHash}
                    className="hash-preview-input"
                  />
                </div>
              )}

              <div className="metadata-submit-row">
                <button
                  type="button"
                  className="btn-editorial-primary"
                  onClick={handleRunVerification}
                  disabled={isProcessing}
                >
                  {isProcessing ? 'Checking offer...' : 'Check this offer'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

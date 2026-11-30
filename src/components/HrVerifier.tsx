/**
 * @file src/components/HrVerifier.tsx
 * HR / Company Verifier dashboard for reviewing candidate offers, verifying document integrity,
 * reporting discrepancies, and adding official digital signatures.
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type { CompanyRegistryEntry, OfferItem, Role, AuthSession } from '../types';
import { verifyOfferIntegrity } from '../core/signing';
import { resolveCandidateName } from '../core/extractMetadata';
import { TrustBadge } from './TrustBadge';
import {
  BuildingIcon,
  CheckIcon,
  AlertTriangleIcon,
  AlertCircleIcon,
  ShieldIcon,
  CopyIcon,
} from './Icons';

export interface HrVerifierProps {
  offers: OfferItem[];
  currentUser?: AuthSession | null;
  currentRole?: Role;
  onApproveAndSign: (
    offerId: string,
    hrIdentity: { id?: string; fullName: string; company?: string; isSample?: boolean } | string
  ) => Promise<void>;
  onFlagDiscrepancy: (
    offerId: string,
    reason: string,
    hrIdentity: { id?: string; fullName: string; company?: string } | string
  ) => void;
  onConfirmFraud: (target: string) => void;
  companyRegistry?: CompanyRegistryEntry[];
  onAddRecruiterEmail?: (email: string) => void;
  onRemoveRecruiterEmail?: (email: string) => void;
  onPublishDomain?: (domain: string) => void;
  onMarkIssuance?: (referenceOrHash: string, status: 'issued' | 'denied', reason: string) => void;
}

export const HrVerifier: React.FC<HrVerifierProps> = ({
  offers,
  currentUser,
  currentRole = 'hr',
  onApproveAndSign,
  onFlagDiscrepancy,
  onConfirmFraud,
  companyRegistry = [],
  onAddRecruiterEmail,
  onRemoveRecruiterEmail,
  onPublishDomain,
  onMarkIssuance,
}) => {
  const hrCompany = currentUser?.user?.company || '';
  const isVerifiedNonSampleHr =
    Boolean(currentUser?.user?.accountType === 'hr' && !currentUser?.isSample && hrCompany);
  const myRegistryEntry = useMemo(
    () =>
      companyRegistry.find(
        (c) => c.company.toLowerCase() === hrCompany.trim().toLowerCase()
      ) || null,
    [companyRegistry, hrCompany]
  );

  const [newRecruiterEmail, setNewRecruiterEmail] = useState<string>('');
  const [newOfficialDomain, setNewOfficialDomain] = useState<string>('');
  const [issuanceRef, setIssuanceRef] = useState<string>('');
  const [issuanceStatus, setIssuanceStatus] = useState<'issued' | 'denied'>('issued');
  const [issuanceReason, setIssuanceReason] = useState<string>('');
  const [registryError, setRegistryError] = useState<string>('');
  const hrName = currentUser?.user?.fullName || 'Authorized HR Verifier';
  const hrId = currentUser?.user?.id || 'hr-user';

  // Filter offers by company if currentUser has an assigned company
  const visibleOffers = useMemo(() => {
    if (!hrCompany) return offers;
    const lowerCompany = hrCompany.toLowerCase();
    return offers.filter(
      (o) => (o.metadata.company || '').toLowerCase() === lowerCompany
    );
  }, [offers, hrCompany]);

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedOffer, setSelectedOffer] = useState<OfferItem | null>(null);
  const [discrepancyReason, setDiscrepancyReason] = useState<string>('');
  const [isSigning, setIsSigning] = useState<boolean>(false);
  const [integrityStatus, setIntegrityStatus] = useState<{ isTampered: boolean; reason?: string } | null>(
    null
  );
  const [isFlagModalOpen, setIsFlagModalOpen] = useState<boolean>(false);
  const [isFraudModalOpen, setIsFraudModalOpen] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string>('');
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  // References for dialog focus management
  const flagTriggerRef = useRef<HTMLButtonElement | null>(null);
  const fraudTriggerRef = useRef<HTMLButtonElement | null>(null);
  const flagTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fraudConfirmButtonRef = useRef<HTMLButtonElement | null>(null);

  // Synchronize initial selection
  useEffect(() => {
    if (visibleOffers.length > 0) {
      if (!selectedOffer || !visibleOffers.some((o) => o.id === selectedOffer.id)) {
        setSelectedOffer(visibleOffers[0]);
      }
    } else {
      setSelectedOffer(null);
    }
  }, [visibleOffers, selectedOffer]);

  // Run document integrity verification whenever selected offer changes
  useEffect(() => {
    if (!selectedOffer) {
      setIntegrityStatus(null);
      return;
    }

    let isMounted = true;
    verifyOfferIntegrity(selectedOffer).then((res) => {
      if (isMounted) {
        setIntegrityStatus(res);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [selectedOffer]);

  // Handle Escape key for open dialogs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFlagModalOpen) {
          setIsFlagModalOpen(false);
          flagTriggerRef.current?.focus();
        }
        if (isFraudModalOpen) {
          setIsFraudModalOpen(false);
          fraudTriggerRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFlagModalOpen, isFraudModalOpen]);

  // Focus management when modals open
  useEffect(() => {
    if (isFlagModalOpen) {
      setTimeout(() => flagTextareaRef.current?.focus(), 50);
    }
  }, [isFlagModalOpen]);

  useEffect(() => {
    if (isFraudModalOpen) {
      setTimeout(() => fraudConfirmButtonRef.current?.focus(), 50);
    }
  }, [isFraudModalOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActionNotice('');
    const term = searchTerm.trim().toLowerCase();
    if (!term) return;

    const found = visibleOffers.find(
      (o) =>
        (o.reference && o.reference.toLowerCase() === term) ||
        o.offerHash.toLowerCase() === term ||
        o.offerHash.toLowerCase().includes(term) ||
        o.id.toLowerCase() === term
    );

    if (found) {
      setSelectedOffer(found);
    } else {
      setActionNotice(
        `No offer found matching "${searchTerm}". You can search by offer reference (e.g. HP-XXXX-XXXX) or SHA-256 hash.`
      );
    }
  };

  const handleApproveAndSign = async () => {
    if (!selectedOffer) return;
    try {
      setIsSigning(true);
      await onApproveAndSign(selectedOffer.id, {
        id: hrId,
        fullName: hrName,
        company: hrCompany,
        isSample: Boolean(currentUser?.isSample),
      });
      setActionNotice('Offer approved and digitally signed.');
      const updated = offers.find((o) => o.id === selectedOffer.id);
      if (updated) setSelectedOffer(updated);
    } catch (err: unknown) {
      setActionNotice(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setIsSigning(false);
    }
  };

  const handleFlagDiscrepancySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer || !discrepancyReason.trim()) return;

    onFlagDiscrepancy(selectedOffer.id, discrepancyReason.trim(), {
      id: hrId,
      fullName: hrName,
      company: hrCompany,
    });
    setIsFlagModalOpen(false);
    setDiscrepancyReason('');
    setActionNotice('Discrepancy recorded in the audit log.');
    flagTriggerRef.current?.focus();
  };

  const handleConfirmFraudSubmit = () => {
    if (!selectedOffer) return;
    const target = selectedOffer.metadata.recruiterEmail || selectedOffer.metadata.company;
    if (!target) return;

    onConfirmFraud(target);
    setIsFraudModalOpen(false);
    setActionNotice(`Entity "${target}" has been marked as confirmed fraud on the public ledger.`);
    fraudTriggerRef.current?.focus();
  };

  const copyHash = useCallback((hash: string) => {
    navigator.clipboard?.writeText(hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  }, []);

  // Compile audit log of actions for this company's visible offers
  const auditEntries = useMemo(() => {
    const list: Array<{
      timestamp: string;
      reference: string;
      action: string;
      actor: string;
      details: string;
    }> = [];

    for (const offer of visibleOffers) {
      const ref = offer.reference || offer.id;
      if (offer.hrApproval) {
        list.push({
          timestamp: offer.hrApproval.approvedAt,
          reference: ref,
          action: 'Offer approved and signed',
          actor: offer.hrApproval.approvedBy,
          details: `Signature: ${offer.hrApproval.signature.slice(0, 16)}...`,
        });
      }
      for (const d of offer.discrepancies || []) {
        list.push({
          timestamp: d.flaggedAt,
          reference: ref,
          action: 'Discrepancy reported',
          actor: d.flaggedBy,
          details: d.reason,
        });
      }
    }

    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [visibleOffers]);

  const isHrAuthorized = currentRole === 'hr';

  return (
    <div className="hr-verifier" id="panel-hr" role="tabpanel" aria-labelledby="tab-hr">
      <div className="section-header">
        <h2 className="section-title">
          <BuildingIcon aria-hidden="true" />
          <span>HR Offer Verification</span>
        </h2>
        <p className="section-subtext">
          Review candidate offers issued under {hrCompany ? <strong>{hrCompany}</strong> : 'your company'},
          verify document integrity, report discrepancies, and apply official digital signatures.
        </p>
      </div>

      {/* Verifier Identity Card */}
      <div className="verifier-identity-card" aria-label="Verifier Identity">
        <div className="identity-pill">
          <span className="identity-label">Signed in as:</span>
          <span className="identity-name">{hrName}</span>
          {hrCompany && (
            <span className="identity-company">
              • Verified verifier for <strong>{hrCompany}</strong>
            </span>
          )}
        </div>
      </div>

      {actionNotice && (
        <div className="alert alert-info" role="status">
          {actionNotice}
        </div>
      )}

      {/* Offer Search */}
      <section className="search-section" aria-labelledby="lookup-heading">
        <h3 id="lookup-heading" className="section-subtitle">
          Find an offer
        </h3>
        <form onSubmit={handleSearch} className="search-form">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by offer reference (e.g. HP-XXXX-XXXX) or SHA-256 hash..."
            className="search-input"
            aria-label="Search by offer reference or hash"
          />
          <button type="submit" className="btn-primary">
            Search
          </button>
        </form>

        {/* Quick select pills for sample sessions */}
        {currentUser?.isSample && visibleOffers.length > 0 && (
          <div className="quick-select-pills">
            <span className="pills-label">Sample offers:</span>
            {visibleOffers.map((o) => (
              <button
                key={o.id}
                type="button"
                className={`pill-btn ${selectedOffer?.id === o.id ? 'active' : ''}`}
                onClick={() => setSelectedOffer(o)}
              >
                {o.reference || o.id} ({o.metadata.role || 'Position'})
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Offer Audit Card */}
      {selectedOffer ? (
        <div className="audit-card-grid">
          <div className="card offer-details-card">
            <div className="card-top-row">
              <div>
                <span className="offer-id-tag">{selectedOffer.reference || selectedOffer.id}</span>
                <h3 className="offer-company-heading">{selectedOffer.metadata.company || 'Unknown Company'}</h3>
                <p className="role-text">{selectedOffer.metadata.role || 'General Position'}</p>
              </div>
              <TrustBadge status={selectedOffer.verificationResult.verdict} size="medium" />
            </div>

            <div className="audit-specs-list">
              <div className="spec-row">
                <span className="spec-label">Candidate:</span>
                <span className="spec-val">
                  {selectedOffer.consent?.maskName ? (
                    <span>
                      Candidate (hidden per privacy settings){' '}
                      <span className="consent-masked-badge">Masked</span>
                    </span>
                  ) : (
                    <strong>
                      {resolveCandidateName(
                        selectedOffer.metadata?.candidateName || selectedOffer.candidateName
                      )}
                    </strong>
                  )}
                </span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Compensation:</span>
                <span className="spec-val">
                  {selectedOffer.metadata.baseCtcLpa
                    ? `₹${selectedOffer.metadata.baseCtcLpa} LPA`
                    : 'Unspecified'}{' '}
                  {selectedOffer.metadata.bonusLpa && `(+ ₹${selectedOffer.metadata.bonusLpa} LPA bonus)`}
                </span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Recruiter contact:</span>
                <span className="spec-val">{selectedOffer.metadata.recruiterEmail || 'None identified'}</span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Issue date:</span>
                <span className="spec-val">{selectedOffer.metadata.issueDate || 'Unknown'}</span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Document hash:</span>
                <span className="spec-val font-mono hash-spec" title={selectedOffer.offerHash}>
                  {selectedOffer.offerHash.slice(0, 16)}...{selectedOffer.offerHash.slice(-8)}
                  <button
                    type="button"
                    className="btn-icon-tiny"
                    onClick={() => copyHash(selectedOffer.offerHash)}
                    aria-label="Copy full document hash"
                  >
                    <CopyIcon />
                    {copiedHash && <span className="copy-confirm">Copied</span>}
                  </button>
                </span>
              </div>
            </div>

            {/* Document Integrity Check */}
            <div className="tamper-check-banner">
              {integrityStatus ? (
                integrityStatus.isTampered ? (
                  <div className="tamper-alert danger" role="alert">
                    <AlertTriangleIcon aria-hidden="true" />
                    <div>
                      <strong>Warning: This document has been changed since it was added.</strong>
                      <p>{integrityStatus.reason || 'The text does not match the original digital fingerprint.'}</p>
                    </div>
                  </div>
                ) : (
                  <div className="tamper-alert safe" role="status">
                    <ShieldIcon aria-hidden="true" />
                    <div>
                      <strong>This document has not been changed since it was added.</strong>
                      <p>The stored digital fingerprint matches the document text bit-for-bit.</p>
                    </div>
                  </div>
                )
              ) : (
                <div className="tamper-alert pending">Checking document integrity...</div>
              )}
            </div>

            {/* Digital Signature Status */}
            <div className="signature-status-card">
              <h4 className="card-subheading">Digital signature</h4>
              {selectedOffer.hrApproval ? (
                <div className="approval-badge-box">
                  <div className="signature-info-row">
                    <TrustBadge
                      status={selectedOffer.hrApproval.isSampleSignature ? 'Sample Signed' : 'Signed'}
                      size="small"
                    />
                    <span className="approved-by-text">
                      {selectedOffer.hrApproval.isSampleSignature
                        ? 'Sample approval by: '
                        : 'Confirmed by the company: '}
                      <strong>{selectedOffer.hrApproval.approvedBy}</strong>
                      {selectedOffer.hrApproval.approvedByCompany && (
                        <span> ({selectedOffer.hrApproval.approvedByCompany})</span>
                      )}
                    </span>
                  </div>
                  <p className="signature-timestamp">
                    Timestamp: {new Date(selectedOffer.hrApproval.approvedAt).toLocaleString()}
                  </p>
                  <p className="font-mono signature-hex" title={selectedOffer.hrApproval.signature}>
                    Signature: {selectedOffer.hrApproval.signature.slice(0, 32)}...
                  </p>
                </div>
              ) : (
                <p className="text-muted">This offer is currently awaiting authorized HR signature.</p>
              )}
            </div>

            {/* HR Actions */}
            <div className="hr-actions-toolbar">
              <div className="action-buttons-row">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleApproveAndSign}
                  disabled={isSigning || !isHrAuthorized || !!selectedOffer.hrApproval}
                  title={!isHrAuthorized ? 'Requires HR role' : ''}
                >
                  <CheckIcon aria-hidden="true" />
                  <span>
                    {isSigning
                      ? 'Signing...'
                      : selectedOffer.hrApproval
                      ? 'Signed'
                      : 'Approve and sign'}
                  </span>
                </button>

                <button
                  ref={flagTriggerRef}
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsFlagModalOpen(true)}
                  disabled={!isHrAuthorized}
                >
                  <AlertTriangleIcon aria-hidden="true" />
                  <span>Report a discrepancy</span>
                </button>

                <button
                  ref={fraudTriggerRef}
                  type="button"
                  className="btn-danger"
                  onClick={() => setIsFraudModalOpen(true)}
                  disabled={!isHrAuthorized}
                >
                  <AlertCircleIcon aria-hidden="true" />
                  <span>Mark as fraud</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Review Findings */}
          <div className="card findings-summary-card">
            <h3>Review details</h3>
            <div className="score-badge-large">
              <span>Trust score: </span>
              <strong>{selectedOffer.verificationResult.trustScore} / 100</strong>
            </div>

            <ul className="findings-audit-list">
              {selectedOffer.verificationResult.findings.map((f, i) => (
                <li key={i} className={`audit-finding finding-${f.severity}`}>
                  <div className="audit-finding-header">
                    <strong>{f.ruleId}</strong>
                    <span className="deduction">
                      {f.pointsDeducted > 0 ? `-${f.pointsDeducted} pts` : '0 pts'}
                    </span>
                  </div>
                  <p>{f.message}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="empty-state-card">
          <p>
            {visibleOffers.length === 0
              ? `No candidate offer letters currently submitted for ${hrCompany || 'your company'}.`
              : 'Select or search an offer reference to review details.'}
          </p>
        </div>
      )}

      {/* Company Registry Settings */}
      <section className="search-section" aria-labelledby="company-settings-heading">
        <h3 id="company-settings-heading" className="section-subtitle">
          Company settings ({hrCompany || 'Unassigned'})
        </h3>
        {!isVerifiedNonSampleHr ? (
          <p className="text-muted text-sm">
            Sign in with a verified corporate HR account to manage official recruiter emails,
            domains, and offer issuance records.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginTop: '0.75rem' }}>
            {registryError && (
              <div className="alert alert-danger" role="alert">
                {registryError}
              </div>
            )}

            {/* Official Domains */}
            <div>
              <strong>Official domains:</strong>{' '}
              {myRegistryEntry?.officialDomains.map((d) => (
                <code key={d} style={{ marginRight: '0.5rem' }}>
                  {d}
                </code>
              ))}
              {onPublishDomain && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setRegistryError('');
                    try {
                      onPublishDomain(newOfficialDomain);
                      setNewOfficialDomain('');
                    } catch (err) {
                      setRegistryError(err instanceof Error ? err.message : 'Unable to publish domain.');
                    }
                  }}
                  className="search-form"
                  style={{ marginTop: '0.5rem' }}
                >
                  <input
                    type="text"
                    value={newOfficialDomain}
                    onChange={(e) => setNewOfficialDomain(e.target.value)}
                    placeholder="careers.company.com"
                    className="search-input"
                    aria-label="Publish official domain"
                  />
                  <button type="submit" className="btn-secondary">
                    Publish domain
                  </button>
                </form>
              )}
            </div>

            {/* Official Recruiter Emails */}
            <div>
              <strong>Official recruiter emails:</strong>
              {myRegistryEntry && myRegistryEntry.recruiterEmails.length > 0 ? (
                <ul style={{ marginTop: '0.5rem', listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {myRegistryEntry.recruiterEmails.map((em) => (
                    <li key={em} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <code>{em}</code>
                      {onRemoveRecruiterEmail && (
                        <button
                          type="button"
                          className="btn-danger-outline btn-sm"
                          onClick={() => onRemoveRecruiterEmail(em)}
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted text-sm">No official recruiter emails added yet.</p>
              )}
              {onAddRecruiterEmail && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setRegistryError('');
                    try {
                      onAddRecruiterEmail(newRecruiterEmail);
                      setNewRecruiterEmail('');
                    } catch (err) {
                      setRegistryError(err instanceof Error ? err.message : 'Unable to add recruiter email.');
                    }
                  }}
                  className="search-form"
                  style={{ marginTop: '0.5rem' }}
                >
                  <input
                    type="email"
                    value={newRecruiterEmail}
                    onChange={(e) => setNewRecruiterEmail(e.target.value)}
                    placeholder="recruiter@company.com"
                    className="search-input"
                    aria-label="Add official recruiter email"
                  />
                  <button type="submit" className="btn-secondary">
                    Add recruiter email
                  </button>
                </form>
              )}
            </div>

            {/* Reference Issuance Decision */}
            {onMarkIssuance && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setRegistryError('');
                  try {
                    onMarkIssuance(issuanceRef, issuanceStatus, issuanceReason);
                    setIssuanceRef('');
                    setIssuanceReason('');
                    setActionNotice(`Recorded "${issuanceStatus === 'issued' ? 'Issued by us' : 'We did not issue this'}" in company registry.`);
                  } catch (err) {
                    setRegistryError(err instanceof Error ? err.message : 'Unable to save decision.');
                  }
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
              >
                <strong>Mark reference code or hash issuance:</strong>
                <div className="search-form">
                  <input
                    type="text"
                    value={issuanceRef}
                    onChange={(e) => setIssuanceRef(e.target.value)}
                    placeholder="HP-XXXX-XXXX or SHA-256 hash"
                    className="search-input"
                    aria-label="Reference code or hash"
                  />
                  <select
                    value={issuanceStatus}
                    onChange={(e) => setIssuanceStatus(e.target.value as 'issued' | 'denied')}
                    aria-label="Issuance status"
                    style={{ width: 'auto' }}
                  >
                    <option value="issued">Issued by us</option>
                    <option value="denied">We did not issue this</option>
                  </select>
                </div>
                <div className="search-form">
                  <input
                    type="text"
                    value={issuanceReason}
                    onChange={(e) => setIssuanceReason(e.target.value)}
                    placeholder="Reason for issuance decision..."
                    className="search-input"
                    aria-label="Issuance decision reason"
                  />
                  <button type="submit" className="btn-primary">
                    Save decision
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Discrepancy Modal Dialog (Accessible) */}
      {isFlagModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsFlagModalOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discrepancy-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="discrepancy-modal-title">Report a discrepancy</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => {
                  setIsFlagModalOpen(false);
                  flagTriggerRef.current?.focus();
                }}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleFlagDiscrepancySubmit}>
              <div className="form-group">
                <label htmlFor="discrepancy-reason-input">
                  Reason for discrepancy (required)
                </label>
                <textarea
                  id="discrepancy-reason-input"
                  ref={flagTextareaRef}
                  value={discrepancyReason}
                  onChange={(e) => setDiscrepancyReason(e.target.value)}
                  placeholder="Describe the discrepancy, such as incorrect salary figure, unauthorized recruiter name, or invalid offer date..."
                  rows={4}
                  required
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setIsFlagModalOpen(false);
                    flagTriggerRef.current?.focus();
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-danger">
                  Submit report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Fraud Confirmation Dialog (Accessible) */}
      {isFraudModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsFraudModalOpen(false)}>
          <div
            className="modal-card modal-card-alert"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fraud-modal-title"
            aria-describedby="fraud-modal-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="fraud-modal-title">Confirm fraud report</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => {
                  setIsFraudModalOpen(false);
                  fraudTriggerRef.current?.focus();
                }}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <p id="fraud-modal-desc" className="modal-body-text">
              Are you sure you want to mark{' '}
              <strong>
                {selectedOffer?.metadata.recruiterEmail || selectedOffer?.metadata.company || 'this entity'}
              </strong>{' '}
              as confirmed fraud? This will flag the organization or recruiter on the public transparency
              ledger and cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setIsFraudModalOpen(false);
                  fraudTriggerRef.current?.focus();
                }}
              >
                Cancel
              </button>
              <button
                ref={fraudConfirmButtonRef}
                type="button"
                className="btn-danger"
                onClick={handleConfirmFraudSubmit}
              >
                Yes, mark as fraud
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Immutable Audit Log Table */}
      <section className="audit-log-section" aria-labelledby="audit-log-heading">
        <h3 id="audit-log-heading">Audit log</h3>
        <p className="section-subtext">
          A verifiable log of all verification and discrepancy events for {hrCompany || 'your company'}.
        </p>

        {auditEntries.length > 0 ? (
          <table className="audit-table">
            <thead>
              <tr>
                <th scope="col">Date and time</th>
                <th scope="col">Offer reference</th>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {auditEntries.map((entry, index) => (
                <tr key={index}>
                  <td>{new Date(entry.timestamp).toLocaleString()}</td>
                  <td>
                    <code>{entry.reference}</code>
                  </td>
                  <td>{entry.action}</td>
                  <td>{entry.actor}</td>
                  <td>{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-muted">No audit events recorded yet for this company.</p>
        )}
      </section>
    </div>
  );
};

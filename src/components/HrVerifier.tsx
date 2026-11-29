/**
 * @file src/components/HrVerifier.tsx
 * HR / Company Verifier dashboard for auditing offers, verifying cryptographic hashes,
 * detecting post-issue document tampering, and signing offers with Web Crypto ECDSA P-256.
 */

import React, { useState, useEffect, useMemo } from 'react';
import type { OfferItem, Role } from '../types';
import { verifyOfferIntegrity } from '../core/signing';
import { TrustBadge } from './TrustBadge';

interface HrVerifierProps {
  offers: OfferItem[];
  currentRole: Role;
  onApproveAndSign: (offerId: string, hrName: string) => Promise<void>;
  onFlagDiscrepancy: (offerId: string, reason: string, hrName: string) => void;
  onConfirmFraud: (target: string) => void;
}

export const HrVerifier: React.FC<HrVerifierProps> = ({
  offers,
  currentRole,
  onApproveAndSign,
  onFlagDiscrepancy,
  onConfirmFraud,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('offer-google-seed-01');
  const [selectedOffer, setSelectedOffer] = useState<OfferItem | null>(null);
  const [hrName, setHrName] = useState<string>('Sarah Jenkins (Lead HR Business Partner)');
  const [discrepancyReason, setDiscrepancyReason] = useState<string>('');
  const [isSigning, setIsSigning] = useState<boolean>(false);
  const [integrityStatus, setIntegrityStatus] = useState<{ isTampered: boolean; reason?: string } | null>(
    null
  );
  const [isFlagModalOpen, setIsFlagModalOpen] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string>('');

  // Initial lookup selection
  useEffect(() => {
    if (offers.length > 0 && !selectedOffer) {
      setSelectedOffer(offers[0]);
    }
  }, [offers, selectedOffer]);

  // Run live integrity audit whenever selected offer changes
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

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActionNotice('');
    const term = searchTerm.trim().toLowerCase();
    const found = offers.find(
      (o) => o.id.toLowerCase() === term || o.offerHash.toLowerCase() === term || o.offerHash.toLowerCase().includes(term)
    );
    if (found) {
      setSelectedOffer(found);
    } else {
      setActionNotice(`No offer matched "${searchTerm}". Both Offer IDs (e.g. offer-google-seed-01) and SHA-256 hashes are accepted.`);
    }
  };

  const handleApproveAndSign = async () => {
    if (!selectedOffer) return;
    try {
      setIsSigning(true);
      await onApproveAndSign(selectedOffer.id, hrName);
      setActionNotice('Successfully approved and cryptographically signed offer with ECDSA P-256.');
      // Refresh selected offer
      const updated = offers.find((o) => o.id === selectedOffer.id);
      if (updated) setSelectedOffer(updated);
    } catch (err: unknown) {
      setActionNotice(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setIsSigning(false);
    }
  };

  const handleFlagDiscrepancy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer || !discrepancyReason.trim()) return;

    onFlagDiscrepancy(selectedOffer.id, discrepancyReason.trim(), hrName);
    setIsFlagModalOpen(false);
    setDiscrepancyReason('');
    setActionNotice('Discrepancy recorded in immutable audit log.');
  };

  const handleConfirmFraud = () => {
    if (!selectedOffer) return;
    const target = selectedOffer.metadata.recruiterEmail || selectedOffer.metadata.company;
    if (!target) return;

    onConfirmFraud(target);
    setActionNotice(`Entity "${target}" escalated to Verified Fraud status.`);
  };

  // Compile audit log of all flagged discrepancies across offers
  const allDiscrepancies = useMemo(() => {
    return offers.flatMap((o) =>
      (o.discrepancies || []).map((d) => ({
        offerId: o.id,
        company: o.metadata.company || 'Unknown',
        role: o.metadata.role || 'Unspecified',
        ...d,
      }))
    );
  }, [offers]);

  return (
    <div className="hr-verifier" id="panel-hr" role="tabpanel" aria-labelledby="tab-hr">
      <div className="section-header">
        <h2 className="section-title">🏢 Enterprise HR Verification &amp; Cryptographic Signer</h2>
        <p className="section-subtext">
          Inspect candidate offer submissions, verify digital signature integrity, check for
          unauthorized tampering, and countersign authentic employment offers using ECDSA P-256.
        </p>
      </div>

      {actionNotice && (
        <div className="alert alert-info" role="status">
          {actionNotice}
        </div>
      )}

      {/* Lookup Bar */}
      <section className="search-section" aria-labelledby="lookup-heading">
        <h3 id="lookup-heading" className="visually-hidden">
          Offer Lookup
        </h3>
        <form onSubmit={handleSearch} className="search-form">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Offer ID (e.g. offer-google-seed-01) or SHA-256 Hash (both accepted)..."
            className="search-input"
            aria-label="Search by Offer ID or Hash"
          />
          <button type="submit" className="btn-primary">
            Search Portal Record
          </button>
        </form>

        <div className="quick-select-pills">
          <span className="pills-label">Sample Records:</span>
          {offers.slice(0, 4).map((o) => (
            <button
              key={o.id}
              type="button"
              className={`pill-btn ${selectedOffer?.id === o.id ? 'active' : ''}`}
              onClick={() => setSelectedOffer(o)}
            >
              {o.metadata.company || o.id} ({o.id})
            </button>
          ))}
        </div>
      </section>

      {/* Offer Audit Card */}
      {selectedOffer ? (
        <div className="audit-card-grid">
          <div className="card offer-details-card">
            <div className="card-top-row">
              <div>
                <span className="offer-id-tag">{selectedOffer.id}</span>
                <h3>{selectedOffer.metadata.company || 'Unknown Company'}</h3>
                <p className="role-text">{selectedOffer.metadata.role || 'General Position'}</p>
              </div>
              <TrustBadge status={selectedOffer.verificationResult.verdict} size="medium" />
            </div>

            <div className="audit-specs-list">
              <div className="spec-row">
                <span className="spec-label">Candidate Name:</span>
                <span className="spec-val">
                  {selectedOffer.consent?.maskName ? (
                    <span>
                      <strong>Candidate (hidden)</strong>{' '}
                      <span className="consent-masked-badge">Masked per candidate consent</span>
                    </span>
                  ) : (
                    <strong>{selectedOffer.candidateName}</strong>
                  )}
                </span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Compensation:</span>
                <span className="spec-val">
                  {selectedOffer.metadata.baseCtcLpa
                    ? `₹${selectedOffer.metadata.baseCtcLpa} LPA`
                    : 'Unspecified'}{' '}
                  {selectedOffer.metadata.bonusLpa && `(+ ₹${selectedOffer.metadata.bonusLpa} LPA Bonus)`}
                </span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Recruiter Contact:</span>
                <span className="spec-val">{selectedOffer.metadata.recruiterEmail || 'None identified'}</span>
              </div>
              <div className="spec-row">
                <span className="spec-label">Issue Date:</span>
                <span className="spec-val">{selectedOffer.metadata.issueDate || 'Unknown'}</span>
              </div>
              <div className="spec-row">
                <span className="spec-label">SHA-256 Digest:</span>
                <span className="spec-val font-mono hash-spec" title={selectedOffer.offerHash}>
                  {selectedOffer.offerHash.slice(0, 16)}...{selectedOffer.offerHash.slice(-12)}
                </span>
              </div>
            </div>

            {/* Tamper Detection Status Banner */}
            <div className="tamper-check-banner">
              {integrityStatus ? (
                integrityStatus.isTampered ? (
                  <div className="tamper-alert danger">
                    <span className="icon">⚠️</span>
                    <div>
                      <strong>Document Tampering Detected!</strong>
                      <p>{integrityStatus.reason}</p>
                    </div>
                  </div>
                ) : (
                  <div className="tamper-alert safe">
                    <span className="icon">🛡️</span>
                    <div>
                      <strong>Cryptographic Integrity Verified</strong>
                      <p>Stored SHA-256 fingerprint matches normalized document content bit-for-bit.</p>
                    </div>
                  </div>
                )
              ) : (
                <div className="tamper-alert pending">Checking document integrity...</div>
              )}
            </div>

            {/* Digital Signature Status */}
            <div className="signature-status-card">
              <h4>ECDSA P-256 Cryptographic Signature</h4>
              {selectedOffer.hrApproval ? (
                <div className="approval-badge-box">
                  <div className="signature-info-row">
                    <TrustBadge status="Signed" size="small" />
                    <span className="approved-by-text">
                      Approved by: <strong>{selectedOffer.hrApproval.approvedBy}</strong>
                    </span>
                  </div>
                  <p className="signature-timestamp">
                    Timestamp: {new Date(selectedOffer.hrApproval.approvedAt).toLocaleString()}
                  </p>
                  <p className="font-mono signature-hex" title={selectedOffer.hrApproval.signature}>
                    Sig: {selectedOffer.hrApproval.signature.slice(0, 32)}...
                  </p>
                </div>
              ) : (
                <p className="text-muted">This offer is currently awaiting authorized HR countersignature.</p>
              )}
            </div>

            {/* HR Actions Toolbar */}
            <div className="hr-actions-toolbar">
              <div className="form-group hr-name-input-row">
                <label htmlFor="hr-verifier-name">Signing Identity</label>
                <input
                  id="hr-verifier-name"
                  type="text"
                  value={hrName}
                  onChange={(e) => setHrName(e.target.value)}
                />
              </div>

              <div className="action-buttons-row">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleApproveAndSign}
                  disabled={isSigning || currentRole !== 'hr' || !!selectedOffer.hrApproval}
                  title={currentRole !== 'hr' ? 'Requires HR Role' : ''}
                >
                  {isSigning
                    ? 'Signing with Web Crypto...'
                    : selectedOffer.hrApproval
                    ? '✓ Signed with ECDSA'
                    : '✍️ Approve & Digitally Sign'}
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsFlagModalOpen(true)}
                  disabled={currentRole !== 'hr'}
                >
                  🚩 Flag Discrepancy
                </button>

                <button
                  type="button"
                  className="btn-danger"
                  onClick={handleConfirmFraud}
                  disabled={currentRole !== 'hr'}
                  title="Directly confirm fraud on transparency ledger"
                >
                  ⚡ Confirm Fraud
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Rule Findings */}
          <div className="card findings-summary-card">
            <h3>Detection Rule Deductions</h3>
            <div className="score-badge-large">
              <span>Trust Score: </span>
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
          <p>Select or search an offer record above to audit verification details.</p>
        </div>
      )}

      {/* Discrepancy Modal */}
      {isFlagModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsFlagModalOpen(false)} role="presentation">
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discrepancy-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="discrepancy-modal-title">Flag Offer Discrepancy</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsFlagModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleFlagDiscrepancy}>
              <div className="form-group">
                <label htmlFor="discrepancy-reason-input">Discrepancy Reason</label>
                <textarea
                  id="discrepancy-reason-input"
                  value={discrepancyReason}
                  onChange={(e) => setDiscrepancyReason(e.target.value)}
                  placeholder="Detail invalid compensation annexure, unauthorized signing title, mismatched dates, etc..."
                  rows={4}
                  required
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsFlagModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-danger">
                  Submit to Audit Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discrepancy Audit Log Table */}
      <section className="audit-log-section" aria-labelledby="audit-log-heading">
        <h3 id="audit-log-heading">📋 Enterprise Audit Log: Flagged Discrepancies</h3>
        {allDiscrepancies.length > 0 ? (
          <table className="audit-table">
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Offer ID</th>
                <th scope="col">Company &amp; Role</th>
                <th scope="col">Auditor</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {allDiscrepancies.map((d, index) => (
                <tr key={index}>
                  <td>{new Date(d.flaggedAt).toLocaleString()}</td>
                  <td>
                    <code>{d.offerId}</code>
                  </td>
                  <td>
                    {d.company} - {d.role}
                  </td>
                  <td>{d.flaggedBy}</td>
                  <td>{d.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-muted">No discrepancies flagged across verified records.</p>
        )}
      </section>
    </div>
  );
};

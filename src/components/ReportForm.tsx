/**
 * @file src/components/ReportForm.tsx
 * Modal dialog for reporting fraudulent recruiters, fake offers, or spoofed companies.
 * Computes client-side SHA-256 evidence hashes and immediately updates community risk.
 */

import React, { useState, useEffect, useRef } from 'react';
import { sha256Hex } from '../core/hash';
import { isValidEvidenceHash } from '../core/blacklist';

interface ReportFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitReport: (data: {
    target: string;
    targetType: 'email' | 'company';
    reason: string;
    evidenceHash: string;
  }) => void;
  initialTarget?: string;
}

export const ReportForm: React.FC<ReportFormProps> = ({
  isOpen,
  onClose,
  onSubmitReport,
  initialTarget = '',
}) => {
  const [target, setTarget] = useState<string>(initialTarget);
  const [targetType, setTargetType] = useState<'email' | 'company'>('email');
  const [reason, setReason] = useState<string>('');
  const [evidenceMode, setEvidenceMode] = useState<'file' | 'hash'>('file');
  const [evidenceHash, setEvidenceHash] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isHashing, setIsHashing] = useState<boolean>(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialTarget) {
      setTarget(initialTarget);
      setTargetType(initialTarget.includes('@') ? 'email' : 'company');
    }
  }, [initialTarget]);

  // Focus trap & Esc key handling
  useEffect(() => {
    if (!isOpen) return;

    firstInputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsHashing(true);
      setError('');
      setFileName(file.name);
      const buffer = await file.arrayBuffer();
      const hash = await sha256Hex(buffer);
      setEvidenceHash(hash);
    } catch {
      setError('Failed to compute evidence hash from selected file.');
    } finally {
      setIsHashing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!target.trim()) {
      setError('Please provide the recruiter email or company name.');
      return;
    }

    if (!reason.trim() || reason.trim().length < 5) {
      setError('Please provide a descriptive explanation (minimum 5 characters).');
      return;
    }

    if (!isValidEvidenceHash(evidenceHash)) {
      setError('Invalid evidence hash: Must be a 64-character hexadecimal SHA-256 string.');
      return;
    }

    try {
      onSubmitReport({
        target: target.trim(),
        targetType,
        reason: reason.trim(),
        evidenceHash: evidenceHash.trim().toLowerCase(),
      });
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to submit fraud report.');
      }
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 id="report-modal-title">🚨 Report Recruitment Fraud &amp; Impersonation</h3>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close fraud reporting modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="report-form">
          {error && (
            <div className="form-error-alert" role="alert">
              <strong>Error:</strong> {error}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="report-target-type">Entity Type</label>
            <select
              id="report-target-type"
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as 'email' | 'company')}
            >
              <option value="email">Recruiter Email Address</option>
              <option value="company">Company / Agency Name</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="report-target-input">Target Entity</label>
            <input
              id="report-target-input"
              ref={firstInputRef}
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={targetType === 'email' ? 'e.g. recruiter@fake-hr.com' : 'e.g. Apex Placement Scam Ltd'}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="report-reason-input">Reason &amp; Fraud Category</label>
            <textarea
              id="report-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe fraudulent activity (e.g., advance fee demand, forged offer letter, fake interview)..."
              rows={3}
              required
            />
          </div>

          <div className="form-group">
            <span className="field-group-label">Evidence Verification (SHA-256 Digest)</span>
            <div className="radio-toggle-group">
              <label className="radio-label">
                <input
                  type="radio"
                  name="evidenceMode"
                  value="file"
                  checked={evidenceMode === 'file'}
                  onChange={() => setEvidenceMode('file')}
                />
                Upload Evidence File (Auto-Hashed)
              </label>
              <label className="radio-label">
                <input
                  type="radio"
                  name="evidenceMode"
                  value="hash"
                  checked={evidenceMode === 'hash'}
                  onChange={() => setEvidenceMode('hash')}
                />
                Paste 64-char Hex Hash
              </label>
            </div>

            {evidenceMode === 'file' ? (
              <div className="file-evidence-upload">
                <input
                  type="file"
                  id="evidence-file"
                  onChange={handleFileUpload}
                  aria-label="Upload evidence file to compute SHA-256 hash"
                />
                {isHashing && <p className="text-muted">Computing cryptographic hash...</p>}
                {fileName && !isHashing && (
                  <p className="file-chosen-notice">
                    File: <strong>{fileName}</strong>
                  </p>
                )}
              </div>
            ) : (
              <input
                type="text"
                value={evidenceHash}
                onChange={(e) => setEvidenceHash(e.target.value)}
                placeholder="Paste 64-character hex SHA-256 hash..."
                className="font-mono"
              />
            )}

            {evidenceHash && (
              <div className="computed-hash-preview">
                <small>Evidence Fingerprint: </small>
                <code>{evidenceHash.slice(0, 20)}...{evidenceHash.slice(-8)}</code>
              </div>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-danger">
              Submit Community Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

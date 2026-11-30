/**
 * @file src/components/ReportForm.tsx
 * Modal dialog for reporting fraudulent recruiters, fake offers, or spoofed organizations.
 * Computes client-side SHA-256 evidence fingerprint; no files are ever uploaded.
 */

import React, { useState, useEffect, useRef } from 'react';
import { sha256Hex } from '../core/hash';
import { isValidEvidenceHash } from '../core/blacklist';
import { AlertCircleIcon, ShieldIcon } from './Icons';

export interface ReportFormProps {
  isOpen: boolean;
  onClose: () => void;
  isAuthenticated?: boolean;
  onSubmitReport: (data: {
    target: string;
    targetType: 'email' | 'company';
    category: string;
    reason: string;
    incidentDate: string;
    evidenceHash: string;
  }) => void;
  initialTarget?: string;
}

export const ReportForm: React.FC<ReportFormProps> = ({
  isOpen,
  onClose,
  isAuthenticated = false,
  onSubmitReport,
  initialTarget = '',
}) => {
  const [target, setTarget] = useState<string>(initialTarget);
  const [targetType, setTargetType] = useState<'email' | 'company'>('email');
  const [category, setCategory] = useState<string>('Advance fee / deposit');
  const [reason, setReason] = useState<string>('');
  const [incidentDate, setIncidentDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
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
      setError('Failed to compute evidence fingerprint from the selected file.');
    } finally {
      setIsHashing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isAuthenticated) {
      setError('You must be signed in to submit a fraud report.');
      return;
    }

    if (!target.trim()) {
      setError('Please provide the recruiter email address or organization name.');
      return;
    }

    if (!reason.trim() || reason.trim().length < 10) {
      setError('Please provide an explanation of the fraud (minimum 10 characters).');
      return;
    }

    if (reason.trim().length > 500) {
      setError('Description must be 500 characters or fewer.');
      return;
    }

    if (!incidentDate.trim()) {
      setError('Please provide the incident date.');
      return;
    }

    if (!isValidEvidenceHash(evidenceHash)) {
      setError('Invalid evidence fingerprint: Must be a valid non-placeholder 64-character hexadecimal SHA-256 string.');
      return;
    }

    try {
      onSubmitReport({
        target: target.trim(),
        targetType,
        category,
        reason: reason.trim(),
        incidentDate: incidentDate.trim(),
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
          <h3 id="report-modal-title" className="modal-title-with-icon">
            <AlertCircleIcon aria-hidden="true" />
            <span>Report recruitment fraud</span>
          </h3>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        {/* Client-side Privacy Explanation */}
        <div className="privacy-callout">
          <ShieldIcon aria-hidden="true" />
          <div>
            <strong>Client-side verification only</strong>
            <p>
              When you select an evidence file (e.g. fraudulent email or offer PDF), only its SHA-256
              fingerprint is computed locally in your browser. The file itself is never uploaded to any
              server.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="report-form">
          {error && (
            <div className="form-error-alert" role="alert">
              <strong>Error:</strong> {error}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="report-target-type">Entity type</label>
            <select
              id="report-target-type"
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as 'email' | 'company')}
            >
              <option value="email">Recruiter email address</option>
              <option value="company">Company or agency name</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="report-target-input">Target entity</label>
            <input
              id="report-target-input"
              ref={firstInputRef}
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={targetType === 'email' ? 'recruiter@fake-domain.com' : 'Suspect Recruiting Agency'}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="report-category">Category</label>
            <select
              id="report-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="Advance fee / deposit">Advance fee / security deposit</option>
              <option value="Domain spoofing / impersonation">Domain spoofing / impersonation</option>
              <option value="Forged offer letter">Forged offer letter</option>
              <option value="Fake interview / phishing">Fake interview / phishing</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="report-incident-date">Incident date</label>
            <input
              id="report-incident-date"
              type="date"
              value={incidentDate}
              onChange={(e) => setIncidentDate(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="report-reason-input">Description (max 500 characters)</label>
            <textarea
              id="report-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              placeholder="Describe the activity (e.g. advance fee request, fake interview, forged offer letter)..."
              rows={3}
              required
            />
          </div>

          <div className="form-group">
            <span className="field-group-label">Evidence verification (SHA-256 fingerprint)</span>
            <div className="radio-toggle-group">
              <label className="radio-label">
                <input
                  type="radio"
                  name="evidenceMode"
                  value="file"
                  checked={evidenceMode === 'file'}
                  onChange={() => setEvidenceMode('file')}
                />
                <span>Select evidence file (computed locally)</span>
              </label>
              <label className="radio-label">
                <input
                  type="radio"
                  name="evidenceMode"
                  value="hash"
                  checked={evidenceMode === 'hash'}
                  onChange={() => setEvidenceMode('hash')}
                />
                <span>Paste 64-character SHA-256 fingerprint</span>
              </label>
            </div>

            {evidenceMode === 'file' ? (
              <div className="file-evidence-upload">
                <input
                  type="file"
                  id="evidence-file"
                  onChange={handleFileUpload}
                  aria-label="Upload evidence file to compute SHA-256 fingerprint"
                />
                {isHashing && <p className="text-muted">Computing SHA-256 fingerprint...</p>}
                {fileName && !isHashing && (
                  <p className="file-chosen-notice">
                    Selected file: <strong>{fileName}</strong>
                  </p>
                )}
              </div>
            ) : (
              <input
                type="text"
                value={evidenceHash}
                onChange={(e) => setEvidenceHash(e.target.value)}
                placeholder="Paste 64-character hexadecimal SHA-256 fingerprint..."
                className="font-mono"
              />
            )}

            {evidenceHash && (
              <div className="computed-hash-preview">
                <small>Evidence fingerprint: </small>
                <code>{evidenceHash.slice(0, 20)}...{evidenceHash.slice(-8)}</code>
              </div>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-danger">
              Submit report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

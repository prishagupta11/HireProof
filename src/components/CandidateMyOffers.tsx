/**
 * @file src/components/CandidateMyOffers.tsx
 * Candidate dashboard view listing all offers created by the authenticated candidate.
 * Displays reference codes, companies, roles, status badges, and actions (view, share, delete).
 */

import React, { useState } from 'react';
import type { ExpiringLink, OfferItem } from '../types';
import { TrustBadge } from './TrustBadge';
import { CopyIcon, CheckIcon, TrashIcon, ShieldIcon } from './Icons';

interface CandidateMyOffersProps {
  offers: OfferItem[];
  expiringLinks?: ExpiringLink[];
  onRevokeLink?: (linkId: string) => void;
  onViewOffer: (offer: OfferItem) => void;
  onDeleteOffer: (offerId: string) => void;
  onStartNewVerification: () => void;
}

export const CandidateMyOffers: React.FC<CandidateMyOffersProps> = ({
  offers,
  expiringLinks = [],
  onRevokeLink,
  onViewOffer,
  onDeleteOffer,
  onStartNewVerification,
}) => {
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [offerToDelete, setOfferToDelete] = useState<OfferItem | null>(null);

  const copyRef = (ref: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(ref).then(() => {
        setCopiedRef(ref);
        setTimeout(() => setCopiedRef(null), 2000);
      });
    }
  };

  const handleConfirmDelete = () => {
    if (offerToDelete) {
      onDeleteOffer(offerToDelete.id);
      setOfferToDelete(null);
    }
  };

  return (
    <div className="candidate-my-offers-container">
      <div className="section-header my-offers-header">
        <div>
          <h2 className="section-title">My verified offers</h2>
          <p className="section-subtext">
            Review the status of your submitted offer letters, adjust sharing permissions, or inspect verification details.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={onStartNewVerification}
        >
          Add an offer letter
        </button>
      </div>

      {offers.length === 0 ? (
        <div className="empty-state-card" role="region" aria-label="No offers on file">
          <ShieldIcon size={36} className="empty-state-icon" />
          <h3>You haven&apos;t added an offer yet. Start by adding your offer letter.</h3>
          <p className="text-muted">
            Upload a document or paste text to verify employer contact information, evaluate compensation against regional benchmarks, and protect your privacy.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={onStartNewVerification}
          >
            Add an offer letter
          </button>
        </div>
      ) : (
        <div className="table-responsive">
          <table className="ledger-table" aria-label="My offers table">
            <thead>
              <tr>
                <th scope="col">Reference</th>
                <th scope="col">Company</th>
                <th scope="col">Role</th>
                <th scope="col">Added on</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((offer) => (
                <tr key={offer.id}>
                  <td>
                    <div className="reference-cell">
                      <span className="font-mono font-bold">{offer.reference || offer.id}</span>
                      <button
                        type="button"
                        className="copy-btn-inline"
                        onClick={() => copyRef(offer.reference || offer.id)}
                        aria-label={`Copy reference ${offer.reference || offer.id}`}
                      >
                        {copiedRef === (offer.reference || offer.id) ? (
                          <CheckIcon size={12} />
                        ) : (
                          <CopyIcon size={12} />
                        )}
                      </button>
                    </div>
                  </td>
                  <td>
                    <strong>{offer.metadata.company || 'Not detected'}</strong>
                  </td>
                  <td>{offer.metadata.role || 'Unspecified'}</td>
                  <td>
                    {new Date(offer.createdAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>
                  <td>
                    <TrustBadge status={offer.verificationResult.verdict} size="small" />
                  </td>
                  <td>
                    <div className="action-buttons-inline">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => onViewOffer(offer)}
                      >
                        View result
                      </button>
                      {onRevokeLink &&
                        expiringLinks
                          .filter(
                            (l) =>
                              l.offerId === offer.id &&
                              !l.revoked &&
                              new Date(l.expiresAt).getTime() > Date.now()
                          )
                          .map((activeLink) => (
                            <button
                              key={activeLink.id}
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => onRevokeLink(activeLink.id)}
                            >
                              Revoke link
                            </button>
                          ))}
                      <button
                        type="button"
                        className="btn-danger-outline btn-sm"
                        onClick={() => setOfferToDelete(offer)}
                        aria-label={`Delete offer ${offer.reference}`}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {offerToDelete && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setOfferToDelete(null)}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="delete-dialog-title">Delete this offer record?</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setOfferToDelete(null)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <p className="dialog-text">
              Are you sure you want to delete the offer record for{' '}
              <strong>{offerToDelete.metadata.company || 'this offer'}</strong> (Reference:{' '}
              <code>{offerToDelete.reference}</code>)? This action cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOfferToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={handleConfirmDelete}
              >
                Yes, delete offer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

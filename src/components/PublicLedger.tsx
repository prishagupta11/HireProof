/**
 * @file src/components/PublicLedger.tsx
 * Public transparency ledger displaying anonymized consent-verified compensation benchmarks
 * and community-reported recruitment fraud blacklist with cryptographic evidence hashes.
 */

import React, { useState, useMemo } from 'react';
import type { BlacklistEntry, CompensationBenchmark, OfferItem, Role } from '../types';
import { BENCHMARKS } from '../core/benchmarks';
import { TrustBadge } from './TrustBadge';
import { ReportForm } from './ReportForm';

interface PublicLedgerProps {
  offers: OfferItem[];
  blacklistEntries: BlacklistEntry[];
  currentRole: Role;
  onSubmitReport: (data: {
    target: string;
    targetType: 'email' | 'company';
    reason: string;
    evidenceHash: string;
  }) => void;
}

export const PublicLedger: React.FC<PublicLedgerProps> = ({
  offers,
  blacklistEntries,
  onSubmitReport,
}) => {
  const [activeTab, setActiveTab] = useState<'benchmarks' | 'blacklist'>('benchmarks');
  const [blacklistFilter, setBlacklistFilter] = useState<'All' | 'Verified Fraud' | 'Under Review'>('All');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);

  // Derive aggregated salary statistics combining industry benchmarks + consent-verified offers
  const aggregatedBenchmarks = useMemo(() => {
    return BENCHMARKS.map((bench: CompensationBenchmark) => {
      // Find matching verified offers where candidate has explicitly granted benchmark consent
      // and verdict is Likely Genuine
      const matched = offers.filter((o) => {
        const oRole = o.metadata.role?.toLowerCase() || '';
        const bRole = bench.role.toLowerCase();
        return (
          o.verificationResult.verdict === 'Likely Genuine' &&
          o.consent?.benchmarkOnly === true &&
          (oRole.includes(bRole) || bRole.includes(oRole)) &&
          o.metadata.baseCtcLpa !== null
        );
      });

      const offerCtcs = matched
        .map((o) => o.metadata.baseCtcLpa!)
        .filter((ctc) => ctc > 0)
        .sort((a, b) => a - b);

      let liveMedian: number | null = null;
      if (offerCtcs.length > 0) {
        const mid = Math.floor(offerCtcs.length / 2);
        liveMedian =
          offerCtcs.length % 2 !== 0
            ? offerCtcs[mid]
            : Math.round(((offerCtcs[mid - 1] + offerCtcs[mid]) / 2) * 10) / 10;
      }

      return {
        role: bench.role,
        minLpa: bench.minLpa,
        medianLpa: bench.medianLpa,
        maxLpa: bench.maxLpa,
        sampleCount: bench.sampleCount,
        liveCount: offerCtcs.length,
        liveMedian,
      };
    });
  }, [offers]);

  // Filter blacklist entries by status and search keyword
  const filteredBlacklist = useMemo(() => {
    return blacklistEntries.filter((entry) => {
      const matchesStatus = blacklistFilter === 'All' || entry.status === blacklistFilter;
      const cleanSearch = searchFilter.trim().toLowerCase();
      const matchesSearch =
        !cleanSearch ||
        entry.target.toLowerCase().includes(cleanSearch) ||
        entry.evidenceHashes.some((h) => h.toLowerCase().includes(cleanSearch));
      return matchesStatus && matchesSearch;
    });
  }, [blacklistEntries, blacklistFilter, searchFilter]);

  return (
    <div className="public-ledger" id="panel-auditor" role="tabpanel" aria-labelledby="tab-auditor">
      <div className="section-header ledger-header-row">
        <div>
          <h2 className="section-title">🌐 Public Transparency &amp; Fraud Prevention Ledger</h2>
          <p className="section-subtext">
            Crowdsourced recruitment threat intelligence and anonymized compensation transparency
            powered by cryptographic verification.
          </p>
        </div>
        <button
          type="button"
          className="btn-danger btn-large"
          onClick={() => setIsReportModalOpen(true)}
        >
          🚨 Report Recruitment Fraud
        </button>
      </div>

      {/* Sub-tab navigation */}
      <div className="ledger-tabs-nav" role="tablist" aria-label="Transparency views">
        <button
          type="button"
          role="tab"
          id="tab-sub-benchmarks"
          aria-selected={activeTab === 'benchmarks'}
          aria-controls="panel-sub-benchmarks"
          className={`ledger-tab ${activeTab === 'benchmarks' ? 'active' : ''}`}
          onClick={() => setActiveTab('benchmarks')}
        >
          📊 Anonymized Compensation Benchmarks
        </button>
        <button
          type="button"
          role="tab"
          id="tab-sub-blacklist"
          aria-selected={activeTab === 'blacklist'}
          aria-controls="panel-sub-blacklist"
          className={`ledger-tab ${activeTab === 'blacklist' ? 'active' : ''}`}
          onClick={() => setActiveTab('blacklist')}
        >
          🛡️ Community Fraud Blacklist ({blacklistEntries.length})
        </button>
      </div>

      {/* Section 1: Anonymized Benchmarks */}
      {activeTab === 'benchmarks' && (
        <section
          className="ledger-content-section"
          id="panel-sub-benchmarks"
          role="tabpanel"
          aria-labelledby="tab-sub-benchmarks"
        >
          <div className="benchmarks-intro">
            <h3>Verified Regional Compensation Distributions (LPA)</h3>
            <p className="text-muted">
              Aggregated strictly from consent-approved employment offers and regional market datasets.
              Candidate names and employer identities are 100% withheld in compliance with candidate consent.
            </p>
          </div>

          <div className="table-responsive">
            <table className="ledger-table" aria-label="Regional Compensation Benchmarks">
              <thead>
                <tr>
                  <th scope="col">Designation / Role</th>
                  <th scope="col">Reference dataset (illustrative)</th>
                  <th scope="col">Live consent-verified</th>
                </tr>
              </thead>
              <tbody>
                {aggregatedBenchmarks.map((b) => (
                  <tr key={b.role}>
                    <td>
                      <strong>{b.role}</strong>
                    </td>
                    <td>
                      <div>
                        <strong>Median: ₹{b.medianLpa} LPA</strong>
                      </div>
                      <div className="text-muted text-sm">
                        Range: ₹{b.minLpa} – ₹{b.maxLpa} LPA &bull; {b.sampleCount.toLocaleString()} samples
                      </div>
                    </td>
                    <td>
                      {b.liveCount >= 1 && b.liveMedian !== null ? (
                        <div>
                          <strong className="text-success">₹{b.liveMedian} LPA</strong>
                          <span className="sample-count-pill live-pill">
                            {`${b.liveCount} live offer${b.liveCount > 1 ? 's' : ''}`}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 2: Blacklist & Community Fraud Reports */}
      {activeTab === 'blacklist' && (
        <section
          className="ledger-content-section"
          id="panel-sub-blacklist"
          role="tabpanel"
          aria-labelledby="tab-sub-blacklist"
        >
          <div className="blacklist-controls-row">
            <div className="filter-buttons" role="group" aria-label="Filter by fraud status">
              {(['All', 'Verified Fraud', 'Under Review'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`filter-btn ${blacklistFilter === status ? 'active' : ''}`}
                  onClick={() => setBlacklistFilter(status)}
                >
                  {status}
                </button>
              ))}
            </div>

            <div className="search-box">
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search target email, company, or evidence hash..."
                className="search-input-sm"
                aria-label="Search blacklist by target or hash"
              />
            </div>
          </div>

          <div className="table-responsive">
            <table className="ledger-table" aria-label="Community Fraud Blacklist">
              <thead>
                <tr>
                  <th scope="col">Target Entity</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Reports</th>
                  <th scope="col">Cryptographic Evidence Hash</th>
                  <th scope="col">Ecosystem Risk</th>
                </tr>
              </thead>
              <tbody>
                {filteredBlacklist.length > 0 ? (
                  filteredBlacklist.map((entry) => (
                    <tr key={entry.target}>
                      <td>
                        <strong>{entry.target}</strong>
                      </td>
                      <td>
                        <span className="entity-type-tag">{entry.targetType}</span>
                      </td>
                      <td>
                        <TrustBadge status={entry.status} size="small" />
                      </td>
                      <td>{entry.reportCount} confirmed</td>
                      <td>
                        {entry.evidenceHashes.map((h, i) => (
                          <span
                            key={i}
                            className="evidence-hash-chip font-mono"
                            title={`Full Evidence SHA-256: ${h}`}
                            aria-label={`Evidence Hash: ${h}`}
                          >
                            {h.slice(0, 10)}...{h.slice(-6)}
                          </span>
                        ))}
                      </td>
                      <td>
                        <div className="risk-meter-wrapper">
                          <div
                            role="meter"
                            className="risk-meter-bar"
                            style={{
                              width: `${entry.ecosystemRisk}%`,
                              backgroundColor:
                                entry.ecosystemRisk > 70
                                  ? '#ef4444'
                                  : entry.ecosystemRisk > 40
                                  ? '#f59e0b'
                                  : '#10b981',
                            }}
                            aria-label={`Ecosystem risk for ${entry.target}`}
                            aria-valuenow={entry.ecosystemRisk}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          />
                          <span className="risk-score-text">{entry.ecosystemRisk}/100</span>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="text-center text-muted">
                      No blacklist entries matching &quot;{searchFilter}&quot;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Fraud Report Modal */}
      <ReportForm
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        onSubmitReport={onSubmitReport}
      />
    </div>
  );
};

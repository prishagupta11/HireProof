/**
 * @file src/components/PublicLedger.tsx
 * Public transparency ledger displaying anonymized compensation benchmarks
 * and a community fraud blacklist with cryptographic evidence fingerprints.
 */

import React, { useState, useMemo } from 'react';
import type { BlacklistEntry, CompensationBenchmark, OfferItem, Role } from '../types';
import { BENCHMARKS } from '../core/benchmarks';
import { TrustBadge } from './TrustBadge';
import { ReportForm } from './ReportForm';
import { GlobeIcon, AlertCircleIcon, ShieldIcon } from './Icons';

export interface PublicLedgerProps {
  offers: OfferItem[];
  blacklistEntries: BlacklistEntry[];
  currentRole?: Role;
  onSubmitReport: (data: {
    target: string;
    targetType: 'email' | 'company';
    reason: string;
    evidenceHash: string;
  }) => void;
}

type SortField = 'role' | 'refMedian' | 'liveMedian';
type SortOrder = 'asc' | 'desc';

export const PublicLedger: React.FC<PublicLedgerProps> = ({
  offers,
  blacklistEntries,
  onSubmitReport,
}) => {
  const [activeTab, setActiveTab] = useState<'benchmarks' | 'blacklist'>('benchmarks');
  const [blacklistFilter, setBlacklistFilter] = useState<'All' | 'Verified Fraud' | 'Under Review'>('All');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [benchmarkSearch, setBenchmarkSearch] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('role');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);

  // Derive aggregated salary statistics combining illustrative industry benchmarks + live verified offers
  const aggregatedBenchmarks = useMemo(() => {
    return BENCHMARKS.map((bench: CompensationBenchmark) => {
      // Find matching verified offers where candidate explicitly granted benchmark consent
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

  // Filter and sort benchmarks
  const processedBenchmarks = useMemo(() => {
    const q = benchmarkSearch.trim().toLowerCase();
    const filtered = aggregatedBenchmarks.filter(
      (b) => !q || b.role.toLowerCase().includes(q)
    );

    return filtered.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'role') {
        comparison = a.role.localeCompare(b.role);
      } else if (sortField === 'refMedian') {
        comparison = a.medianLpa - b.medianLpa;
      } else if (sortField === 'liveMedian') {
        const aVal = a.liveMedian ?? -1;
        const bVal = b.liveMedian ?? -1;
        comparison = aVal - bVal;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [aggregatedBenchmarks, benchmarkSearch, sortField, sortOrder]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Filter blacklist entries by status and search keyword
  const filteredBlacklist = useMemo(() => {
    return blacklistEntries.filter((entry) => {
      const matchesStatus =
        blacklistFilter === 'All' ||
        (blacklistFilter === 'Verified Fraud' && entry.status === 'Verified Fraud') ||
        (blacklistFilter === 'Under Review' && entry.status === 'Under Review');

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
          <h2 className="section-title">
            <GlobeIcon aria-hidden="true" />
            <span>Public Transparency Ledger</span>
          </h2>
          <p className="section-subtext">
            Transparent compensation insights contributed with candidate consent, alongside a community
            fraud blacklist supported by cryptographic evidence fingerprints.
          </p>
        </div>
        <button
          type="button"
          className="btn-danger btn-large"
          onClick={() => setIsReportModalOpen(true)}
        >
          <AlertCircleIcon aria-hidden="true" />
          <span>Report recruitment fraud</span>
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
          Anonymized compensation benchmarks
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
          Community fraud blacklist ({blacklistEntries.length})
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
            <div className="privacy-callout">
              <ShieldIcon aria-hidden="true" />
              <div>
                <strong>Candidate privacy guaranteed</strong>
                <p>
                  Figures below combine published industry reference datasets with live offers where candidates
                  opted in to aggregate sharing. All candidate names and offer IDs are omitted.
                </p>
              </div>
            </div>

            <div className="benchmarks-controls-row">
              <input
                type="text"
                value={benchmarkSearch}
                onChange={(e) => setBenchmarkSearch(e.target.value)}
                placeholder="Filter by role name..."
                className="search-input-sm"
                aria-label="Filter benchmarks by role name"
              />
              <span className="text-muted text-sm">
                Showing {processedBenchmarks.length} of {aggregatedBenchmarks.length} roles
              </span>
            </div>
          </div>

          <div className="table-responsive">
            <table className="ledger-table" aria-label="Regional compensation benchmarks">
              <thead>
                <tr>
                  <th scope="col">
                    <button
                      type="button"
                      className="table-sort-btn"
                      onClick={() => handleSort('role')}
                    >
                      Role {sortField === 'role' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th scope="col">
                    <button
                      type="button"
                      className="table-sort-btn"
                      onClick={() => handleSort('refMedian')}
                    >
                      Reference ranges (illustrative){' '}
                      {sortField === 'refMedian' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th scope="col">
                    <button
                      type="button"
                      className="table-sort-btn"
                      onClick={() => handleSort('liveMedian')}
                    >
                      Contributed by consenting candidates{' '}
                      {sortField === 'liveMedian' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {processedBenchmarks.map((b) => (
                  <tr key={b.role}>
                    <td>
                      <strong>{b.role}</strong>
                    </td>
                    <td>
                      <div>
                        <strong>Median: ₹{b.medianLpa} LPA</strong>
                      </div>
                      <div className="text-muted text-sm">
                        Range: ₹{b.minLpa} – ₹{b.maxLpa} LPA &bull; {b.sampleCount.toLocaleString()} reference samples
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
          <div className="blacklist-guide-box">
            <p>
              <strong>Status definitions:</strong>
            </p>
            <ul>
              <li>
                <strong>Confirmed fraud:</strong> Verified by authorized company representatives with matching evidence fingerprints.
              </li>
              <li>
                <strong>Under review:</strong> Community reports received and currently being verified.
              </li>
            </ul>
          </div>

          <div className="blacklist-controls-row">
            <div className="filter-buttons" role="group" aria-label="Filter by fraud status">
              {(['All', 'Verified Fraud', 'Under Review'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`filter-btn ${blacklistFilter === status ? 'active' : ''}`}
                  onClick={() => setBlacklistFilter(status)}
                >
                  {status === 'Verified Fraud'
                    ? 'Confirmed fraud'
                    : status === 'Under Review'
                    ? 'Under review'
                    : 'All'}
                </button>
              ))}
            </div>

            <div className="search-box">
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search target email, company, or fingerprint..."
                className="search-input-sm"
                aria-label="Search blacklist by target or fingerprint"
              />
            </div>
          </div>

          <div className="table-responsive">
            <table className="ledger-table" aria-label="Community fraud blacklist">
              <thead>
                <tr>
                  <th scope="col">Target entity</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Reports</th>
                  <th scope="col">Evidence fingerprint</th>
                  <th scope="col">Risk level</th>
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
                            title={`Full evidence SHA-256: ${h}`}
                            aria-label={`Evidence fingerprint: ${h}`}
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
                            aria-label={`Risk level for ${entry.target}`}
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

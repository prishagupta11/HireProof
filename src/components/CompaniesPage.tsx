/**
 * @file src/components/CompaniesPage.tsx
 * Public Company Registry directory displaying registered companies,
 * their official domains, and aggregate counts of confirmed/denied offers (counts only).
 */

import React from 'react';
import type { CompanyRegistryEntry } from '../types';
import { getPublicCompanySummaries } from '../core/companyRegistry';

export interface CompaniesPageProps {
  companyRegistry: CompanyRegistryEntry[];
}

export const CompaniesPage: React.FC<CompaniesPageProps> = ({ companyRegistry }) => {
  const summaries = React.useMemo(
    () => getPublicCompanySummaries(companyRegistry),
    [companyRegistry]
  );

  return (
    <div className="public-ledger" aria-labelledby="companies-heading">
      <div className="section-header">
        <h2 id="companies-heading" className="section-title">
          Registered Companies
        </h2>
        <p className="section-subtext">
          Participating companies, their verified official domains, and aggregate counts of confirmed
          and denied offer references. Individual recruiter emails and candidate details are never shown here.
        </p>
      </div>

      <div className="table-responsive">
        <table className="ledger-table" aria-label="Registered companies directory">
          <thead>
            <tr>
              <th scope="col">Company</th>
              <th scope="col">Official domains</th>
              <th scope="col">Confirmed offers</th>
              <th scope="col">Denied offers</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((item) => (
              <tr key={item.company}>
                <td>
                  <strong>{item.company}</strong>
                </td>
                <td>
                  {item.officialDomains.map((d) => (
                    <code key={d} style={{ marginRight: '0.5rem' }}>
                      {d}
                    </code>
                  ))}
                </td>
                <td>{item.confirmedCount}</td>
                <td>{item.deniedCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

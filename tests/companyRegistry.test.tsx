/**
 * @file tests/companyRegistry.test.tsx
 * Unit & UI tests for the Company Registry:
 *  - Official domain enforcement for recruiter emails
 *  - RECRUITER_LISTED_BY_COMPANY positive finding
 *  - COMPANY_DENIED_ISSUANCE critical finding capping verdict at High Risk
 *  - Cross-company & sample HR edit isolation
 *  - Public CompaniesPage showing counts only (zero recruiter emails or candidate PII)
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  createInitialCompanyRegistry,
  addOfficialRecruiterEmail,
  removeOfficialRecruiterEmail,
  publishOfficialDomain,
  markReferenceIssuance,
  type RegistryActor,
} from '../src/core/companyRegistry';
import { runVerification } from '../src/core/detection';
import { extractMetadata } from '../src/core/extractMetadata';
import { CompaniesPage } from '../src/components/CompaniesPage';
import {
  DEMO_RAW_TEXTS,
  OFFICIAL_DOMAINS,
  INITIAL_OFFERS,
} from '../src/data/seed';
import type { VerificationContext } from '../src/types';

describe('Company Registry (src/core/companyRegistry.ts)', () => {
  const googleHr: RegistryActor = {
    id: 'hr-google-1',
    fullName: 'Sarah Jenkins',
    accountType: 'hr',
    company: 'Google',
    isSample: false,
  };

  const amazonHr: RegistryActor = {
    id: 'hr-amazon-1',
    fullName: 'Amazon Recruiter',
    accountType: 'hr',
    company: 'Amazon',
    isSample: false,
  };

  const sampleGoogleHr: RegistryActor = {
    id: 'sample-hr',
    fullName: 'Sample HR',
    accountType: 'hr',
    company: 'Google',
    isSample: true,
  };

  it('enforces official domains when adding recruiter emails and supports publish/remove', () => {
    const initial = createInitialCompanyRegistry();

    // Reject off-domain / free-mail recruiter email
    const badEmail = addOfficialRecruiterEmail(initial, 'Google', 'hr@gmail.com', googleHr);
    expect(badEmail.success).toBe(false);
    expect(badEmail.error).toContain('official domains');

    // Accept official domain recruiter email
    const added = addOfficialRecruiterEmail(initial, 'Google', 'recruitment@google.com', googleHr);
    expect(added.success).toBe(true);
    const googleEntry = added.registry.find((c) => c.company === 'Google');
    expect(googleEntry?.recruiterEmails).toContain('recruitment@google.com');

    // Publish new careers domain and add email on it
    const pub = publishOfficialDomain(added.registry, 'Google', 'careers.google.com', googleHr);
    expect(pub.success).toBe(true);
    const added2 = addOfficialRecruiterEmail(pub.registry, 'Google', 'talent@careers.google.com', googleHr);
    expect(added2.success).toBe(true);

    // Remove recruiter email
    const removed = removeOfficialRecruiterEmail(added2.registry, 'Google', 'talent@careers.google.com', googleHr);
    expect(removed.success).toBe(true);
    expect(removed.registry.find((c) => c.company === 'Google')?.recruiterEmails).not.toContain(
      'talent@careers.google.com'
    );
  });

  it('prevents HR of another company and sample HR from editing the registry', () => {
    const initial = createInitialCompanyRegistry();

    const crossCompany = addOfficialRecruiterEmail(initial, 'Google', 'recruitment@google.com', amazonHr);
    expect(crossCompany.success).toBe(false);
    expect(crossCompany.error).toContain('Unauthorized');

    const sampleAttempt = markReferenceIssuance(
      initial,
      'Google',
      'HP-1234-5678',
      'issued',
      'Sample test',
      sampleGoogleHr
    );
    expect(sampleAttempt.success).toBe(false);
    expect(sampleAttempt.error).toContain('Unauthorized');
  });

  it('adds RECRUITER_LISTED_BY_COMPANY when recruiter email is listed in Company Registry', () => {
    const initial = createInitialCompanyRegistry();
    const { registry } = addOfficialRecruiterEmail(initial, 'Google', 'recruitment@google.com', googleHr);

    const context: VerificationContext = {
      existingOffers: INITIAL_OFFERS,
      officialDomains: OFFICIAL_DOMAINS,
      blacklistEntries: [],
      fraudReports: [],
      companyRegistry: registry,
    };

    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: 'unique-registry-listed-hash',
        metadata: extractMetadata(DEMO_RAW_TEXTS.genuineGoogle),
      },
      context
    );

    const listedFinding = res.findings.find((f) => f.ruleId === 'RECRUITER_LISTED_BY_COMPANY');
    expect(listedFinding).toBeDefined();
    expect(listedFinding?.pointsDeducted).toBe(0);
    expect(res.verdict).toBe('Likely Genuine');
  });

  it('raises COMPANY_DENIED_ISSUANCE and caps verdict at High Risk when company marks "We did not issue this"', () => {
    const initial = createInitialCompanyRegistry();
    const { registry } = markReferenceIssuance(
      initial,
      'Google',
      'HP-FAKE-9999',
      'denied',
      'We did not issue this reference code.',
      googleHr
    );

    const context: VerificationContext = {
      existingOffers: [],
      officialDomains: OFFICIAL_DOMAINS,
      blacklistEntries: [],
      fraudReports: [],
      companyRegistry: registry,
    };

    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: 'unique-denied-offer-hash',
        metadata: extractMetadata(DEMO_RAW_TEXTS.genuineGoogle),
        reference: 'HP-FAKE-9999',
      },
      context
    );

    const denialFinding = res.findings.find((f) => f.ruleId === 'COMPANY_DENIED_ISSUANCE');
    expect(denialFinding).toBeDefined();
    expect(denialFinding?.severity).toBe('critical');
    expect(res.verdict).toBe('High Risk');
    expect(res.trustScore).toBeLessThanOrEqual(39);
  });

  it('public CompaniesPage displays registered companies, official domains, and counts only (no recruiter emails)', () => {
    let registry = createInitialCompanyRegistry();
    registry = addOfficialRecruiterEmail(registry, 'Google', 'secret-recruiter@google.com', googleHr).registry;
    registry = markReferenceIssuance(registry, 'Google', 'HP-1111-2222', 'issued', 'Valid', googleHr).registry;
    registry = markReferenceIssuance(registry, 'Google', 'HP-9999-0000', 'denied', 'Forged', googleHr).registry;

    render(<CompaniesPage companyRegistry={registry} />);

    expect(screen.getByRole('heading', { name: /Registered Companies/i })).toBeDefined();
    expect(screen.getByText('Google')).toBeDefined();
    expect(screen.getByText('google.com')).toBeDefined();
    expect(screen.queryByText(/secret-recruiter@google\.com/i)).toBeNull();
    expect(screen.queryByText(/HP-1111-2222/i)).toBeNull();
  });
});

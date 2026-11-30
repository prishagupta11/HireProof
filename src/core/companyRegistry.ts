/**
 * @file src/core/companyRegistry.ts
 * Company Registry management for official recruiter emails, official domains,
 * and reference/hash issuance decisions ("Issued by us" / "We did not issue this").
 */

import type { CompanyRegistryEntry, PublicCompanySummary } from '../types';
import { isValidEmail } from './sanitize';
import { FREE_EMAIL_DOMAINS, getEmailDomain } from './domainRules';
import { OFFICIAL_DOMAINS } from '../data/seed';

export interface RegistryActor {
  id: string;
  fullName: string;
  accountType: 'candidate' | 'hr';
  company?: string;
  isSample?: boolean;
}

/**
 * Builds the initial Company Registry seeded from OFFICIAL_DOMAINS.
 */
export function createInitialCompanyRegistry(): CompanyRegistryEntry[] {
  return Object.entries(OFFICIAL_DOMAINS).map(([company, domains]) => ({
    company,
    officialDomains: [...domains],
    recruiterEmails: [],
    issuanceDecisions: {},
  }));
}

/**
 * Checks whether an actor is a verified (non-sample) HR user belonging to `targetCompany`.
 */
export function isVerifiedCompanyHr(
  actor: RegistryActor | null | undefined,
  targetCompany: string
): boolean {
  if (!actor || actor.accountType !== 'hr' || actor.isSample) {
    return false;
  }
  if (!actor.company || !targetCompany) {
    return false;
  }
  return actor.company.trim().toLowerCase() === targetCompany.trim().toLowerCase();
}

function isDomainAllowedForCompany(domain: string, officialDomains: string[]): boolean {
  const clean = domain.trim().toLowerCase();
  return officialDomains.some(
    (od) => clean === od.toLowerCase() || clean.endsWith(`.${od.toLowerCase()}`)
  );
}

/**
 * Adds an official recruiter email address to a company's registry.
 * Requires verified HR of that company and an email on one of the company's official domains.
 */
export function addOfficialRecruiterEmail(
  registry: CompanyRegistryEntry[],
  company: string,
  email: string,
  actor: RegistryActor | null | undefined
): { success: boolean; error?: string; registry: CompanyRegistryEntry[] } {
  if (!isVerifiedCompanyHr(actor, company)) {
    return {
      success: false,
      error: `Unauthorized: Only a verified HR user of ${company} can edit this company's registry.`,
      registry,
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { success: false, error: 'Please enter a valid email address.', registry };
  }

  const entry = registry.find((c) => c.company.toLowerCase() === company.trim().toLowerCase());
  if (!entry) {
    return { success: false, error: `Company "${company}" is not in the registry.`, registry };
  }

  const domain = getEmailDomain(cleanEmail);
  if (!isDomainAllowedForCompany(domain, entry.officialDomains)) {
    return {
      success: false,
      error: `Recruiter email "@${domain}" must be on ${entry.company}'s official domains (${entry.officialDomains.join(', ')}).`,
      registry,
    };
  }

  if (entry.recruiterEmails.includes(cleanEmail)) {
    return { success: false, error: 'This recruiter email is already listed.', registry };
  }

  return {
    success: true,
    registry: registry.map((c) =>
      c.company.toLowerCase() === entry.company.toLowerCase()
        ? { ...c, recruiterEmails: [...c.recruiterEmails, cleanEmail] }
        : c
    ),
  };
}

/**
 * Removes an official recruiter email address from a company's registry.
 */
export function removeOfficialRecruiterEmail(
  registry: CompanyRegistryEntry[],
  company: string,
  email: string,
  actor: RegistryActor | null | undefined
): { success: boolean; error?: string; registry: CompanyRegistryEntry[] } {
  if (!isVerifiedCompanyHr(actor, company)) {
    return {
      success: false,
      error: `Unauthorized: Only a verified HR user of ${company} can edit this company's registry.`,
      registry,
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  return {
    success: true,
    registry: registry.map((c) =>
      c.company.toLowerCase() === company.trim().toLowerCase()
        ? { ...c, recruiterEmails: c.recruiterEmails.filter((e) => e !== cleanEmail) }
        : c
    ),
  };
}

/**
 * Publishes an official careers/HR domain for a company.
 */
export function publishOfficialDomain(
  registry: CompanyRegistryEntry[],
  company: string,
  domain: string,
  actor: RegistryActor | null | undefined
): { success: boolean; error?: string; registry: CompanyRegistryEntry[] } {
  if (!isVerifiedCompanyHr(actor, company)) {
    return {
      success: false,
      error: `Unauthorized: Only a verified HR user of ${company} can publish official domains.`,
      registry,
    };
  }

  const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  if (!cleanDomain || cleanDomain.includes('@') || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) {
    return { success: false, error: 'Please enter a valid domain name (e.g. careers.company.com).', registry };
  }
  if (FREE_EMAIL_DOMAINS.has(cleanDomain)) {
    return { success: false, error: 'Free webmail providers cannot be published as official company domains.', registry };
  }

  const entry = registry.find((c) => c.company.toLowerCase() === company.trim().toLowerCase());
  if (!entry) {
    return { success: false, error: `Company "${company}" is not in the registry.`, registry };
  }
  if (entry.officialDomains.includes(cleanDomain)) {
    return { success: false, error: 'This domain is already published.', registry };
  }

  return {
    success: true,
    registry: registry.map((c) =>
      c.company.toLowerCase() === entry.company.toLowerCase()
        ? { ...c, officialDomains: [...c.officialDomains, cleanDomain] }
        : c
    ),
  };
}

/**
 * Marks a reference code or offer hash as "Issued by us" or "We did not issue this" with a reason.
 */
export function markReferenceIssuance(
  registry: CompanyRegistryEntry[],
  company: string,
  referenceOrHash: string,
  status: 'issued' | 'denied',
  reason: string,
  actor: RegistryActor | null | undefined,
  now = Date.now()
): { success: boolean; error?: string; registry: CompanyRegistryEntry[] } {
  if (!isVerifiedCompanyHr(actor, company)) {
    return {
      success: false,
      error: `Unauthorized: Only a verified HR user of ${company} can mark issuance decisions.`,
      registry,
    };
  }

  const cleanKey = referenceOrHash.trim().toLowerCase();
  if (!cleanKey) {
    return { success: false, error: 'Please enter an offer reference code or SHA-256 hash.', registry };
  }

  const cleanReason = reason.trim();
  if (!cleanReason) {
    return { success: false, error: 'Please provide a reason for this issuance decision.', registry };
  }

  const entry = registry.find((c) => c.company.toLowerCase() === company.trim().toLowerCase());
  if (!entry) {
    return { success: false, error: `Company "${company}" is not in the registry.`, registry };
  }

  return {
    success: true,
    registry: registry.map((c) =>
      c.company.toLowerCase() === entry.company.toLowerCase()
        ? {
            ...c,
            issuanceDecisions: {
              ...c.issuanceDecisions,
              [cleanKey]: {
                status,
                reason: cleanReason,
                actor: actor!.fullName,
                updatedAt: new Date(now).toISOString(),
              },
            },
          }
        : c
    ),
  };
}

/**
 * Checks whether a recruiter email is explicitly listed in a company's registry.
 */
export function isRecruiterListedByCompany(
  registry: CompanyRegistryEntry[],
  company: string | null,
  recruiterEmail: string | null
): CompanyRegistryEntry | null {
  if (!company || !recruiterEmail || !registry?.length) {
    return null;
  }
  const cleanEmail = recruiterEmail.trim().toLowerCase();
  const cleanCompany = company.trim().toLowerCase();
  return (
    registry.find(
      (c) =>
        (c.company.toLowerCase().includes(cleanCompany) || cleanCompany.includes(c.company.toLowerCase())) &&
        c.recruiterEmails.includes(cleanEmail)
    ) || null
  );
}

/**
 * Checks whether any company in the registry has marked a reference code or hash as denied ("We did not issue this").
 */
export function findCompanyDenial(
  registry: CompanyRegistryEntry[],
  reference?: string | null,
  offerHash?: string | null
): { company: string; reason: string } | null {
  if (!registry?.length) return null;
  const keys = [reference?.trim().toLowerCase(), offerHash?.trim().toLowerCase()].filter(
    (k): k is string => Boolean(k)
  );
  if (keys.length === 0) return null;

  for (const entry of registry) {
    for (const k of keys) {
      const decision = entry.issuanceDecisions[k];
      if (decision && decision.status === 'denied') {
        return { company: entry.company, reason: decision.reason };
      }
    }
  }
  return null;
}

/**
 * Returns public company summaries containing ONLY company name, official domains,
 * and aggregate counts of confirmed/denied offers (no recruiter emails or offer details).
 */
export function getPublicCompanySummaries(
  registry: CompanyRegistryEntry[]
): PublicCompanySummary[] {
  return registry.map((entry) => {
    const decisions = Object.values(entry.issuanceDecisions);
    const confirmedCount = decisions.filter((d) => d.status === 'issued').length;
    const deniedCount = decisions.filter((d) => d.status === 'denied').length;
    return {
      company: entry.company,
      officialDomains: [...entry.officialDomains],
      confirmedCount,
      deniedCount,
    };
  });
}

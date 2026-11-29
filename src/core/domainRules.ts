/**
 * @file src/core/domainRules.ts
 * Domain verification, homoglyph normalization, and lookalike detection.
 * Flags free-mail recruiter addresses and typosquatting impersonation attacks.
 */

import type { Finding } from '../types';
import {
  PENALTY_FREE_MAIL,
  PENALTY_LOOKALIKE_DOMAIN,
  PENALTY_DOMAIN_MISMATCH,
  PENALTY_DOMAIN_UNVERIFIABLE,
  PENALTY_RECRUITER_EMAIL_MISSING,
  PENALTY_RECRUITER_EMAIL_INVALID,
} from './detection';

export const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'ymail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'rediffmail.com',
  'protonmail.com',
  'proton.me',
  'zoho.com',
  'aol.com',
  'mail.com',
  'gmx.com',
  'yandex.com',
  'fastmail.com',
]);

const HOMOGLYPH_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'l',
  '3': 'e',
  '5': 's',
};

const KNOWN_PUBLIC_SUFFIXES = [
  'co.in',
  'com.in',
  'net.in',
  'org.in',
  'gen.in',
  'firm.in',
  'ind.in',
  'com',
  'in',
  'org',
  'net',
  'io',
  'co',
  'ai',
  'dev',
  'app',
  'info',
  'biz',
  'edu',
  'gov',
];

const HYPHENATED_LOOKALIKE_TOKENS = new Set([
  'hr',
  'careers',
  'career',
  'jobs',
  'job',
  'talent',
  'recruit',
  'recruitment',
  'recruiter',
  'hiring',
  'mail',
]);

const MIN_LENGTH_LEVENSHTEIN_ONE = 6;
const MIN_LENGTH_LEVENSHTEIN_TWO = 9;

/**
 * Extracts the lowercase domain name from an email address.
 *
 * @param email - The full email string.
 * @returns Domain portion or empty string if invalid.
 */
export function getEmailDomain(email: string): string {
  if (!email || typeof email !== 'string') {
    return '';
  }
  const parts = email.trim().toLowerCase().split('@');
  return parts.length === 2 ? parts[1].trim() : '';
}

/**
 * Normalizes homoglyphs and typosquatting substitutions:
 * 0->o, 1->l, 3->e, 5->s, rn->m, vv->w, and removes hyphens.
 *
 * @param str - The raw domain or label string.
 * @returns Normalized alphanumeric string.
 */
export function normalizeHomoglyphs(str: string): string {
  if (!str) {
    return '';
  }
  let s = str.toLowerCase().replace(/-/g, '');
  for (const [digit, char] of Object.entries(HOMOGLYPH_MAP)) {
    s = s.split(digit).join(char);
  }
  s = s.replace(/rn/g, 'm').replace(/vv/g, 'w');
  return s;
}

/**
 * Computes classic Levenshtein edit distance between two strings.
 *
 * @param a - First string.
 * @param b - Second string.
 * @returns Minimum edit operations required.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }

  return dp[m][n];
}

/**
 * Splits a domain into its primary label and public suffix.
 * Ignoring known multi-level suffixes like co.in, com, net...
 *
 * @param domain - Full domain name.
 * @returns Object with label and suffix.
 */
export function splitDomainLabel(domain: string): { label: string; suffix: string } {
  const clean = domain.trim().toLowerCase();
  for (const suffix of KNOWN_PUBLIC_SUFFIXES) {
    if (clean.endsWith('.' + suffix)) {
      const label = clean.slice(0, -(suffix.length + 1));
      return { label, suffix };
    }
  }
  const parts = clean.split('.');
  return { label: parts[0] || clean, suffix: parts.slice(1).join('.') };
}

/**
 * Determines whether an email domain is an impersonation or lookalike of an official domain.
 * Rules:
 * (a) Subdomains of official domains (careers.google.com) are NEVER lookalikes.
 * (b) Homoglyph-normalized label equals official label (and domain is not official or subdomain).
 * (c) Label is official label plus a hyphenated token like hr, careers, jobs, talent, recruit, hiring, mail.
 * (d) Fuzzy Levenshtein only when official label has >= 6 chars (dist <= 1; dist <= 2 when >= 9 chars).
 *
 * @param emailDomain - Domain found in recruiter email.
 * @param officialDomain - Official authorized domain of the company.
 * @returns True if lookalike detected.
 */
export function isLookalikeDomain(emailDomain: string, officialDomain: string): boolean {
  const eDomain = emailDomain.trim().toLowerCase();
  const oDomain = officialDomain.trim().toLowerCase();

  // If exact match or legitimate subdomain (e.g. careers.google.com of google.com), never a lookalike
  if (eDomain === oDomain || eDomain.endsWith('.' + oDomain)) {
    return false;
  }

  const { label: eLabel } = splitDomainLabel(eDomain);
  const { label: oLabel } = splitDomainLabel(oDomain);

  // If un-normalized labels are identical, this is a legitimate regional domain (e.g. google.co.in vs google.com)
  if (eLabel === oLabel) {
    return false;
  }

  const normELabel = normalizeHomoglyphs(eLabel);
  const normOLabel = normalizeHomoglyphs(oLabel);

  // Rule (b): Normalized label equals official label (e.g. g00gle.com -> google, rnicrosoft.com -> microsoft)
  if (normELabel === normOLabel) {
    return true;
  }

  // Rule (c): Label is official label plus a hyphenated token like hr, careers, jobs, talent, recruit, hiring, mail
  if (eLabel.includes('-')) {
    const segments = eLabel.split('-');
    if (segments.length === 2) {
      const [first, second] = segments;
      const normFirst = normalizeHomoglyphs(first);
      const normSecond = normalizeHomoglyphs(second);

      if (normFirst === normOLabel && HYPHENATED_LOOKALIKE_TOKENS.has(second)) {
        return true;
      }
      if (normSecond === normOLabel && HYPHENATED_LOOKALIKE_TOKENS.has(first)) {
        return true;
      }
    }
  }

  // Rule (d): Fuzzy Levenshtein only when official label has >= 6 characters
  const officialLen = normOLabel.length;
  if (officialLen >= MIN_LENGTH_LEVENSHTEIN_ONE) {
    const dist = levenshteinDistance(normELabel, normOLabel);
    if (officialLen >= MIN_LENGTH_LEVENSHTEIN_TWO && dist > 0 && dist <= 2) {
      return true;
    }
    if (officialLen >= MIN_LENGTH_LEVENSHTEIN_ONE && dist === 1) {
      return true;
    }
  }

  return false;
}

const COMPANY_LEGAL_STOPWORDS = new Set([
  'pvt',
  'ltd',
  'limited',
  'private',
  'inc',
  'corp',
  'corporation',
  'llc',
  'llp',
  'technologies',
  'solutions',
  'services',
  'systems',
  'india',
  'global',
  'group',
  'the',
  'and',
]);

/**
 * Compares normalized company-name tokens against the sender domain's primary label
 * to assess whether an unregistered company's domain plausibly relates to its name.
 */
export function checkCompanyDomainSimilarity(company: string | null, domain: string): {
  isSimilar: boolean;
  domainLabel: string;
} {
  const domainLabel = splitDomainLabel(domain).label.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!company || !domainLabel) {
    return { isSimilar: false, domainLabel };
  }

  const tokens = company
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !COMPANY_LEGAL_STOPWORDS.has(t));

  if (tokens.length === 0) {
    return { isSimilar: false, domainLabel };
  }

  const isSimilar = tokens.some(
    (token) =>
      domainLabel.includes(token) ||
      token.includes(domainLabel) ||
      (token.length >= 4 && domainLabel.length >= 4 && levenshteinDistance(token, domainLabel) <= 2)
  );

  return { isSimilar, domainLabel };
}

/**
 * Evaluates the recruiter's email domain against corporate official registries.
 *
 * @param email - Recruiter email address.
 * @param company - Claimed company name.
 * @param officialDomains - Map of official domain records.
 * @returns Finding object detailing security assessment.
 */
export function evaluateRecruiterDomain(
  email: string | null,
  company: string | null,
  officialDomains: Record<string, string[]>
): Finding {
  if (!email) {
    return {
      ruleId: 'RECRUITER_EMAIL_MISSING',
      severity: 'warn',
      pointsDeducted: PENALTY_RECRUITER_EMAIL_MISSING,
      message: 'Recruiter email address could not be identified from the offer text.',
    };
  }

  const domain = getEmailDomain(email);
  if (!domain) {
    return {
      ruleId: 'RECRUITER_EMAIL_INVALID',
      severity: 'critical',
      pointsDeducted: PENALTY_RECRUITER_EMAIL_INVALID,
      message: `Invalid recruiter email format: "${email}".`,
    };
  }

  // 1. Free-mail check (severity: warn per verdict calibration)
  if (FREE_EMAIL_DOMAINS.has(domain)) {
    return {
      ruleId: 'DOMAIN_FREE_MAIL',
      severity: 'warn',
      pointsDeducted: PENALTY_FREE_MAIL,
      message: `Recruiter uses a free public email provider (@${domain}) instead of an official corporate domain.`,
    };
  }

  // 2. Identify official domains for the claimed company
  const companyKey = Object.keys(officialDomains).find(
    (key) => company && (key.toLowerCase().includes(company.toLowerCase()) || company.toLowerCase().includes(key.toLowerCase()))
  );

  const companyOfficialList = companyKey ? officialDomains[companyKey] : [];

  // Check lookalike against all registered official domains
  for (const [registeredCompany, domains] of Object.entries(officialDomains)) {
    for (const officialDomain of domains) {
      if (isLookalikeDomain(domain, officialDomain)) {
        return {
          ruleId: 'DOMAIN_LOOKALIKE',
          severity: 'critical',
          pointsDeducted: PENALTY_LOOKALIKE_DOMAIN,
          message: `Suspicious lookalike domain detected: "@${domain}" mimics official corporate domain "@${officialDomain}" (${registeredCompany}).`,
        };
      }
    }
  }

  // 3. Official domain match check
  if (companyOfficialList.length > 0) {
    const isExactMatch = companyOfficialList.some(
      (od) => domain === od.toLowerCase() || domain.endsWith(`.${od.toLowerCase()}`)
    );

    if (isExactMatch) {
      return {
        ruleId: 'DOMAIN_OFFICIAL_MATCH',
        severity: 'info',
        pointsDeducted: 0,
        message: `Verified official domain: "@${domain}" matches the authorized registry for ${companyKey}.`,
      };
    }

    return {
      ruleId: 'DOMAIN_MISMATCH',
      severity: 'warn',
      pointsDeducted: PENALTY_DOMAIN_MISMATCH,
      message: `Domain mismatch: "@${domain}" is not in the registered domain whitelist for ${companyKey} (${companyOfficialList.join(', ')}).`,
    };
  }

  // Company not in registry: emit DOMAIN_UNVERIFIABLE (-15) and check company-token similarity
  const { isSimilar } = checkCompanyDomainSimilarity(company, domain);
  const similarityDetail = company
    ? isSimilar
      ? `Sender domain "@${domain}" shares tokens with "${company}", but this organization is not in the verified registry.`
      : `Sender domain "@${domain}" does not resemble company name "${company}".`
    : `Sender domain "@${domain}" belongs to an unregistered organization.`;

  return {
    ruleId: 'DOMAIN_UNVERIFIABLE',
    severity: 'warn',
    pointsDeducted: PENALTY_DOMAIN_UNVERIFIABLE,
    message: `We could not verify this company's official domain. ${similarityDetail}`,
  };
}

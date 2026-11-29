/**
 * @file src/core/domainRules.ts
 * Domain verification, homoglyph normalization, and lookalike detection.
 * Flags free-mail recruiter addresses and typosquatting impersonation attacks.
 */

import type { Finding } from '../types';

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
  // Digits to characters
  for (const [digit, char] of Object.entries(HOMOGLYPH_MAP)) {
    s = s.split(digit).join(char);
  }
  // Common visual combinations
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
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }

  return dp[m][n];
}

/**
 * Extracts the primary registrable label from a domain (e.g. "google" from "google.com" or "g00gle-hr.com").
 *
 * @param domain - Full domain name.
 * @returns Registrable label.
 */
export function getRegistrableLabel(domain: string): string {
  const parts = domain.toLowerCase().split('.');
  return parts[0] || '';
}

/**
 * Determines whether an email domain is an impersonation or lookalike of an official domain.
 * Evaluates homoglyph normalization and Levenshtein distance <= 2 on the registrable label.
 *
 * @param emailDomain - Domain found in recruiter email.
 * @param officialDomain - Official authorized domain of the company.
 * @returns True if lookalike detected and not identical.
 */
export function isLookalikeDomain(emailDomain: string, officialDomain: string): boolean {
  const eDomain = emailDomain.trim().toLowerCase();
  const oDomain = officialDomain.trim().toLowerCase();

  // If identical, it is an authorized authentic domain, NOT a lookalike
  if (eDomain === oDomain) {
    return false;
  }

  const eLabel = getRegistrableLabel(eDomain);
  const oLabel = getRegistrableLabel(oDomain);

  const normELabel = normalizeHomoglyphs(eLabel);
  const normOLabel = normalizeHomoglyphs(oLabel);

  // If normalized labels match identically (e.g. "g00gle" -> "google")
  if (normELabel === normOLabel) {
    return true;
  }

  // If email domain has extra suffixes like "-hr", "-careers", "-jobs" while base is lookalike
  if (normELabel.startsWith(normOLabel) || normELabel.includes(normOLabel)) {
    return true;
  }

  // Levenshtein distance check on normalized labels
  const dist = levenshteinDistance(normELabel, normOLabel);
  return dist > 0 && dist <= 2;
}

/**
 * Evaluates the recruiter's email domain against corporate official registries.
 *
 * @param email - Recruiter email address.
 * @param company - Claimed company name.
 * @param officialDomains - Map or array of official domain records.
 * @returns Finding object detailing security assessment or null if neutral.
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
      pointsDeducted: 10,
      message: 'Recruiter email address could not be identified from the offer text.',
    };
  }

  const domain = getEmailDomain(email);
  if (!domain) {
    return {
      ruleId: 'RECRUITER_EMAIL_INVALID',
      severity: 'critical',
      pointsDeducted: 30,
      message: `Invalid recruiter email format: "${email}".`,
    };
  }

  // 1. Free-mail check
  if (FREE_EMAIL_DOMAINS.has(domain)) {
    return {
      ruleId: 'DOMAIN_FREE_MAIL',
      severity: 'critical',
      pointsDeducted: 35,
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
          pointsDeducted: 45,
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
      pointsDeducted: 30,
      message: `Domain mismatch: "@${domain}" is not in the registered domain whitelist for ${companyKey} (${companyOfficialList.join(', ')}).`,
    };
  }

  // Company not in registry, but domain is a standard corporate domain
  return {
    ruleId: 'DOMAIN_UNVERIFIED_CORPORATE',
    severity: 'info',
    pointsDeducted: 0,
    message: `Domain "@${domain}" appears to be a valid corporate domain (unregistered in demo whitelist).`,
  };
}

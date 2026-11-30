/**
 * @file src/core/ruleCopy.ts
 * Plain, formal, human-readable explanations and guidance for verification findings.
 * Maps technical rule IDs to calm, respectful, actionable language without jargon.
 */

import type { Verdict } from '../types';

export interface RuleCopyEntry {
  title: string;
  explanation: string;
  nextStep: string;
}

export const RULE_COPY: Record<string, RuleCopyEntry> = {
  EXACT_DUPLICATE_HASH: {
    title: 'Duplicate offer letter',
    explanation: 'An offer letter with the exact same wording has already been submitted to the portal.',
    nextStep: 'Check whether you or a colleague already uploaded this letter, or contact the employer to confirm authenticity.',
  },
  DOMAIN_OFFICIAL_MATCH: {
    title: 'Official company domain',
    explanation: 'The recruiter email domain matches the verified company website on record.',
    nextStep: 'No action needed. The contact domain matches the organization.',
  },
  DOMAIN_SUBDOMAIN_OFFICIAL: {
    title: 'Official corporate subdomain',
    explanation: 'The recruiter address uses an official careers or corporate subdomain registered to the employer.',
    nextStep: 'No action needed. Official subdomains are recognized corporate channels.',
  },
  DOMAIN_FREE_MAIL: {
    title: 'Free email address used',
    explanation: 'The recruiter contacted you from a public webmail service (such as Gmail or Yahoo) rather than an official corporate email domain.',
    nextStep: 'Ask the sender to write to you from their official company email address before proceeding.',
  },
  DOMAIN_LOOKALIKE: {
    title: 'Lookalike or spoofed email domain',
    explanation: 'The sender domain closely mimics an authentic company domain with slight character alterations or hyphens.',
    nextStep: 'Do not reply, send money, or share sensitive personal documents with this sender.',
  },
  DOMAIN_MISMATCH: {
    title: 'Sender domain does not match the company',
    explanation: 'The recruiter email domain belongs to a different organization than the company named in the offer.',
    nextStep: 'Verify whether the sender is an authorized external agency, or contact the hiring company directly.',
  },
  DOMAIN_MISSING: {
    title: 'No recruiter email identified',
    explanation: 'The document does not appear to contain an official recruiter or HR contact email address.',
    nextStep: 'Confirm the recruiter contact details directly through the company official website.',
  },
  DOMAIN_INVALID: {
    title: 'Invalid email address format',
    explanation: 'The recruiter contact information found in the document does not follow standard email formatting.',
    nextStep: 'Check the offer letter for the recruiter correct contact information.',
  },
  COMPENSATION_NORMAL: {
    title: 'Compensation within expected range',
    explanation: 'The offered salary aligns with standard market benchmarks for this role.',
    nextStep: 'No action needed. Compensation is consistent with industry guidelines.',
  },
  COMPENSATION_OUTLIER_HIGH: {
    title: 'Unusually high compensation',
    explanation: 'The offered compensation is significantly higher than typical industry benchmarks for this position.',
    nextStep: 'Be cautious if the sender requests advance payments, training fees, or equipment deposits.',
  },
  COMPENSATION_OUTLIER_LOW: {
    title: 'Compensation below standard benchmark',
    explanation: 'The offered compensation is notably below regional salary ranges for this job designation.',
    nextStep: 'Review the compensation breakdown and benefits schedule with the employer.',
  },
  COMPENSATION_UNSPECIFIED: {
    title: 'Compensation details not detected',
    explanation: 'The document does not specify a distinct base compensation figure.',
    nextStep: 'Request an annexure or written confirmation of the salary package.',
  },
  COMPENSATION_NO_BENCHMARK: {
    title: 'Role benchmark not available',
    explanation: 'No regional salary benchmark data is currently cataloged for this specific job title.',
    nextStep: 'Compare the compensation with peer offers and public industry salary reports.',
  },
  ALL_CLAUSES_PRESENT: {
    title: 'Standard employment clauses present',
    explanation: 'The document includes essential terms covering probation, notice period, joining date, and statutory terms.',
    nextStep: 'Read each clause carefully to ensure you agree with all terms before signing.',
  },
  MISSING_CONTRACT_CLAUSES: {
    title: 'Some standard terms are missing',
    explanation: 'The offer appears to omit standard legal clauses such as notice periods, probation guidelines, or background check terms.',
    nextStep: 'Request an updated offer letter that explicitly outlines standard employment terms.',
  },
  BLACKLIST_VERIFIED_FRAUD: {
    title: 'Sender is flagged for confirmed fraud',
    explanation: 'The recruiter or company has been verified as fraudulent based on multiple independent community incident reports with cryptographic evidence.',
    nextStep: 'Do not interact with this sender. Report any suspicious contact to relevant authorities.',
  },
  BLACKLIST_UNDER_REVIEW: {
    title: 'Sender is currently under review',
    explanation: 'Recent incident reports have been submitted regarding this recruiter or company and are currently being reviewed.',
    nextStep: 'Exercise caution and verify the offer through the employer official website.',
  },
  COMMUNITY_ECOSYSTEM_RISK: {
    title: 'Elevated community risk indicator',
    explanation: 'Community reports indicate unusual or recurring suspicious recruitment patterns associated with this entity.',
    nextStep: 'Independently verify the recruiter identity through verified company phone numbers.',
  },
  SEVERITY_CAP: {
    title: 'Score limit applied for security concerns',
    explanation: 'The overall trust score was capped because one or more serious security concerns were identified.',
    nextStep: 'Review the high-priority concerns listed below before taking any further steps.',
  },
  FIELD_EDITED: {
    title: 'Form field differed from the offer letter',
    explanation:
      'One or more details were edited in the form after extraction. HireProof still evaluated the original values found inside the letter.',
    nextStep: 'Check the original letter text to confirm the sender email, company, and compensation.',
  },
  SCAM_PAYMENT_REQUEST: {
    title: 'Upfront payment or deposit requested',
    explanation:
      'The letter asks for money (processing fee, security deposit, training/kit charge, or UPI/bank transfer). Legitimate employers never charge candidates.',
    nextStep: 'Do not send money, fees, or bank details.',
  },
  SCAM_MESSAGING_ONLY: {
    title: 'Messaging-only or personal email contact requested',
    explanation:
      'The letter directs you to communicate exclusively over Telegram, WhatsApp, or a free personal email address.',
    nextStep: 'Verify the recruiter using an official corporate email or company directory.',
  },
  SCAM_NO_INTERVIEW: {
    title: 'No-interview hiring claim',
    explanation:
      'The letter offers immediate hiring or direct selection without any interview, which is a common scam indicator.',
    nextStep: 'Treat uninterviewed job offers with extreme caution.',
  },
  SCAM_URGENCY: {
    title: 'Artificial time pressure or urgency',
    explanation:
      'The letter pressures you to accept or pay within a short window (such as 24 hours) to discourage verification.',
    nextStep: 'Take time to independently verify the employer before responding.',
  },
  DOMAIN_UNVERIFIABLE: {
    title: "We could not verify this company's official domain",
    explanation:
      'This organization is not in our verified company registry, so we cannot confirm whether the sender domain is authentic.',
    nextStep: 'Check the company website and contact their HR team directly.',
  },
  NEAR_DUPLICATE: {
    title: 'Near-duplicate offer template detected',
    explanation:
      'This letter shares >= 90% of its wording with a previously checked offer, with only minor fields (such as name, reference, or amount) changed.',
    nextStep: 'Confirm directly with the company why a nearly identical letter was issued.',
  },
  COMPENSATION_BENCHMARK_UNAVAILABLE: {
    title: 'Salary benchmark unavailable for this currency',
    explanation:
      'Regional salary benchmarks currently cover INR compensation only. No points were deducted.',
    nextStep: 'Compare the offered compensation against local market data for that currency.',
  },
  RECRUITER_LISTED_BY_COMPANY: {
    title: 'Recruiter listed in official Company Registry',
    explanation:
      'The company has explicitly published this recruiter email address in its verified Company Registry.',
    nextStep: 'Keep the offer reference code for your records.',
  },
  COMPANY_DENIED_ISSUANCE: {
    title: 'Company stated "We did not issue this"',
    explanation:
      'A verified HR representative of the named company marked this reference or fingerprint as not issued by them.',
    nextStep: 'Do not accept this offer or share any personal documents or fees.',
  },
};

export const UNABLE_TO_CHECK_ITEMS: string[] = [
  'Whether the company actually issued the letter',
  'Whether the role exists',
  'Domain age and registration history',
];

/**
 * Returns user-friendly copy for a given rule ID with a safe fallback.
 */
export function getRuleCopy(ruleId: string): RuleCopyEntry {
  if (RULE_COPY[ruleId]) {
    return RULE_COPY[ruleId];
  }

  return {
    title: 'Document observation',
    explanation: 'An observation was recorded during automated verification.',
    nextStep: 'Review the document details with the employer.',
  };
}

/**
 * Formal, human-friendly verdict language and tonal mapping.
 */
export function getVerdictDisplay(verdict: Verdict): {
  label: string;
  tone: 'positive' | 'warning' | 'danger';
  description: string;
} {
  switch (verdict) {
    case 'Likely Genuine':
      return {
        label: 'No red flags found',
        tone: 'positive',
        description:
          'Automated checks found no red flags, though only an HR signature means "Confirmed by the company".',
      };
    case 'Caution':
      return {
        label: 'Proceed with caution',
        tone: 'warning',
        description: 'Some details require closer review before you respond, sign, or share any personal information.',
      };
    case 'High Risk':
      return {
        label: 'High risk – do not share money or documents',
        tone: 'danger',
        description: 'Significant warning signs were detected. Never send money, fees, or sensitive documents to this sender.',
      };
    case 'Duplicate':
      return {
        label: 'Already on file',
        tone: 'warning',
        description: 'An offer with the exact same wording has already been registered in the system.',
      };
    default:
      return {
        label: verdict,
        tone: 'warning',
        description: 'Review the detailed findings below.',
      };
  }
}

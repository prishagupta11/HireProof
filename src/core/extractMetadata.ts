/**
 * @file src/core/extractMetadata.ts
 * Regex heuristics and extraction logic for key offer attributes.
 * Identifies Company, Role, Base CTC, Bonus, Recruiter Email, and Issue Date.
 */

import type { OfferMetadata } from '../types';
import { parseMoney, isValidEmail, detectCurrency } from './sanitize';

const CONFIDENCE_HIGH = 0.95;
const CONFIDENCE_MEDIUM = 0.75;
const CONFIDENCE_LOW = 0.5;

/**
 * Extracts key metadata fields from raw offer letter text along with confidence estimates.
 *
 * @param text - The offer letter text.
 * @returns Extracted OfferMetadata object with confidence scores.
 */
export function extractMetadata(text: string): OfferMetadata {
  const result: OfferMetadata = {
    company: null,
    role: null,
    baseCtcLpa: null,
    bonusLpa: null,
    currency: null,
    recruiterEmail: null,
    issueDate: null,
    joiningDate: null,
    confidence: {},
  };

  if (!text) {
    return result;
  }

  // 1. Recruiter Email Extraction
  const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const emails = text.match(emailRegex);
  if (emails && emails.length > 0) {
    // Prioritize email containing hr, recruiter, careers, talent, or matching signoff
    const preferredEmail = emails.find((e) =>
      /(?:hr|recruitment|recruiter|careers|talent|hiring|people)/i.test(e)
    );
    const selectedEmail = preferredEmail || emails[0];
    if (isValidEmail(selectedEmail)) {
      result.recruiterEmail = selectedEmail;
      result.confidence.recruiterEmail = preferredEmail ? CONFIDENCE_HIGH : CONFIDENCE_MEDIUM;
    }
  }

  // 2. Company Name Extraction
  const companyPatterns = [
    /(?:offer of employment(?:\s+from|\s+at|\s+with)?\s+|welcome to\s+|on behalf of\s+|pleased to offer you(?:\s+employment)?\s+at\s+)([A-Za-z0-9&.,\- ]{2,40}?)(?=[,\n\r.]|is pleased)/i,
    /(?:Company|Organisation|Organization|Employer)\s*[:\-]\s*([A-Za-z0-9&.,\- ]{2,40})/i,
    /^([A-Za-z0-9&., ]{2,35})\s*(?:Private Limited|Pvt\.? Ltd\.?|Inc\.?|Technologies|Corporation|LLC|Solutions)/im,
  ];

  for (const pattern of companyPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const candidateCompany = match[1].trim();
      if (candidateCompany.length > 1 && !/^(the|this|an|a|our)$/i.test(candidateCompany)) {
        result.company = candidateCompany;
        result.confidence.company = CONFIDENCE_HIGH;
        break;
      }
    }
  }

  // Fallback: If recruiter email domain is corporate (e.g. @google.com), infer company
  if (!result.company && result.recruiterEmail) {
    const domainMatch = result.recruiterEmail.match(/@([a-zA-Z0-9-]+)\./);
    if (domainMatch && domainMatch[1] && !['gmail', 'yahoo', 'outlook', 'hotmail', 'protonmail'].includes(domainMatch[1].toLowerCase())) {
      const capitalized = domainMatch[1].charAt(0).toUpperCase() + domainMatch[1].slice(1);
      result.company = capitalized;
      result.confidence.company = CONFIDENCE_LOW;
    }
  }

  // 3. Role / Designation Extraction
  const rolePatterns = [
    /(?:position(?: of)?|role(?: of)?|designation|title)\s*[:\-]\s*([A-Za-z0-9&/\- ]{3,50})(?=[,\n\r.]|$)/i,
    /(?:pleased to offer you the position of|appoint you as|appointed as)\s+([A-Za-z0-9&/\- ]{3,50})(?=[,\n\r.]|$)/i,
    /\b(Software Engineer|Senior Software Engineer|Staff Software Engineer|Frontend Developer|Backend Developer|Full Stack Developer|Data Scientist|Machine Learning Engineer|DevOps Engineer|Product Manager|QA Engineer|UI\/UX Designer)\b/i,
  ];

  for (const pattern of rolePatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      result.role = match[1].trim();
      result.confidence.role = CONFIDENCE_HIGH;
      break;
    }
  }

  // 4. Base CTC & Currency Extraction
  const ctcPatterns = [
    /(?:Cost to Company|CTC|Total CTC|Base Salary|Annual Compensation|Fixed CTC|Annual Fixed Pay)\s*[:\-]?\s*(?:INR|Rs\.?|₹|\$|£|€|USD|GBP|EUR)?\s*([0-9.,]+\s*(?:LPA|lakhs?|lacs?|per annum|\/-\s*per annum)?)/i,
    /(?:INR|₹|\$|£|€)\s*([0-9,]{4,12})\s*(?:per annum|\/-\s*per annum|\/year)?/i,
    /\b([0-9.]+\s*LPA)\b/i,
  ];

  for (const pattern of ctcPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const detectedCur = detectCurrency(match[0]);
      if (detectedCur) {
        result.currency = detectedCur;
      }
      const parsed = parseMoney(match[1]);
      if (parsed !== null) {
        result.baseCtcLpa = parsed;
        result.confidence.baseCtcLpa = CONFIDENCE_HIGH;
        break;
      }
    }
  }

  if (!result.currency) {
    result.currency = detectCurrency(text);
  }

  // 5. Bonus Extraction
  const bonusPatterns = [
    /(?:Joining Bonus|Sign-on Bonus|Retention Bonus|Performance Bonus)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([0-9.,]+\s*(?:LPA|lakhs?|lacs?)?)/i,
    /(?:bonus of)\s*(?:INR|Rs\.?|₹)?\s*([0-9.,]+\s*(?:LPA|lakhs?|lacs?)?)/i,
  ];

  for (const pattern of bonusPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const parsed = parseMoney(match[1]);
      if (parsed !== null) {
        result.bonusLpa = parsed;
        result.confidence.bonusLpa = CONFIDENCE_MEDIUM;
        break;
      }
    }
  }

  // 6. Issue Date Extraction
  const datePatterns = [
    /(?:Date of Issue|Date|Issued on|Dated)\s*[:\-]\s*([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4})/i,
    /(?:Date of Issue|Date|Issued on|Dated)\s*[:\-]\s*([0-9]{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+[0-9]{4})/i,
    /((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+[0-9]{1,2},?\s+[0-9]{4})/i,
    /([0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2})/i,
  ];

  for (const pattern of datePatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      result.issueDate = match[1].trim();
      result.confidence.issueDate = CONFIDENCE_HIGH;
      break;
    }
  }

  // 7. Joining Date Extraction
  const joiningPatterns = [
    /(?:Joining Date|Date of Joining|Reporting Date|Commencement Date|Start Date)\s*[:\-]\s*([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4})/i,
    /(?:Joining Date|Date of Joining|Reporting Date|Commencement Date|Start Date)\s*[:\-]\s*([0-9]{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+[0-9]{4})/i,
    /(?:report\s+for\s+duty\s+on|commence\s+employment\s+on)\s*([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4})/i,
  ];

  for (const pattern of joiningPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      result.joiningDate = match[1].trim();
      result.confidence.joiningDate = CONFIDENCE_HIGH;
      break;
    }
  }

  // 8. Candidate Name Extraction
  const candidateNamePatterns = [
    /(?:Candidate Name|Applicant Name|Employee Name)\s*[:\-]\s*([A-Za-z][A-Za-z.\- ]{1,45}?)(?=[,\n\r]|$)/i,
    /(?:^|\n)\s*(?:Dear|To)\s+(?:Mr\.?|Ms\.?|Mrs\.?|Dr\.?)?\s*([A-Z][A-Za-z.\- ]{1,45}?)(?=[,\n\r:]|$)/,
  ];

  for (const pattern of candidateNamePatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const parsed = match[1].trim();
      if (
        parsed.length > 1 &&
        !/^(candidate|applicant|sir|madam|sir\/madam|all|team|hr)$/i.test(parsed)
      ) {
        result.candidateName = parsed;
        result.confidence.candidateName = CONFIDENCE_HIGH;
        break;
      }
    }
  }

  return result;
}

/**
 * Resolves the candidate name to display:
 * uses the parsed candidateName from the offer letter first (if present and not "Candidate"),
 * falling back to the logged-in user's displayName or "Candidate".
 */
export function resolveCandidateName(
  parsedName?: string | null,
  userDisplayName?: string | null
): string {
  const cleanParsed = parsedName?.trim();
  if (cleanParsed && cleanParsed !== 'Candidate') {
    return cleanParsed;
  }
  const cleanUser = userDisplayName?.trim();
  if (cleanUser) {
    return cleanUser;
  }
  return 'Candidate';
}

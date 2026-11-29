/**
 * @file src/core/sanitize.ts
 * Input sanitization, email verification, and currency parsing utilities.
 * Ensures zero XSS vulnerabilities and strict data integrity.
 */

const MAX_DEFAULT_TEXT_LENGTH = 5000;
const MAX_OFFER_TEXT_LENGTH = 50000;
const CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const HTML_TAG_REGEX = /<[^>]*>/g;
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

const HTML_REPLACEMENTS: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Strips dangerous HTML tags and control characters, escapes special characters,
 * and enforces a maximum length limit.
 *
 * @param input - The untrusted text input.
 * @param maxLength - Maximum permitted character length.
 * @returns Sanitized and escaped string safe for rendering.
 */
export function sanitizeText(input: string, maxLength = MAX_DEFAULT_TEXT_LENGTH): string {
  if (!input || typeof input !== 'string') {
    return '';
  }

  const stripped = input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(HTML_TAG_REGEX, '')
    .trim();

  const escaped = stripped.replace(/[&<>"']/g, (char) => HTML_REPLACEMENTS[char] || char);

  return escaped.slice(0, maxLength);
}

/**
 * Validates whether an email string strictly adheres to standard email formats.
 *
 * @param email - The email string to validate.
 * @returns True if valid, false otherwise.
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== 'string') {
    return false;
  }
  const trimmed = email.trim();
  if (trimmed.length > 254) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

/**
 * Parses monetary compensation strings in various Indian and international notations
 * and normalizes the value to Lakhs Per Annum (LPA).
 * Supports: "18 LPA", "18.5 lakhs", "₹ 1,800,000", "25,00,000 per annum", "1800000", "INR 20,00,000".
 *
 * @param raw - The raw salary string.
 * @returns Number in LPA (e.g. 18.0) or null if unparseable.
 */
export function parseMoney(raw: string): number | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }

  const clean = raw.trim().toLowerCase();

  // Pattern: "18.5 LPA" or "18 LPA" or "18.5 lakhs / per annum"
  const lpaMatch = clean.match(/([\d]+(?:\.[\d]+)?)\s*(?:lpa|lakh|lakhs|lac|lacs)/i);
  if (lpaMatch) {
    const val = parseFloat(lpaMatch[1]);
    return isNaN(val) || val <= 0 ? null : Math.round(val * 100) / 100;
  }

  // Pattern: currency symbols or full numbers like "₹ 1,800,000" or "25,00,000" or "1800000"
  // Remove currency markers and spaces
  const numericOnly = clean
    .replace(/[₹$€£,]|inr|rs\.?|per annum|\/year|\/annum/gi, '')
    .trim();

  const numVal = parseFloat(numericOnly);
  if (isNaN(numVal) || numVal <= 0) {
    return null;
  }

  // If number is >= 100,000, convert to LPA (1 Lakh = 100,000)
  if (numVal >= 100000) {
    const lpa = numVal / 100000;
    return Math.round(lpa * 100) / 100;
  }

  // If number is between 1 and 500 without explicit "lakhs", assume already in LPA
  if (numVal > 0 && numVal <= 500) {
    return Math.round(numVal * 100) / 100;
  }

  return null;
}

/**
 * Sanitizes large text blocks such as offer letter contents with higher length thresholds.
 *
 * @param raw - The raw text of the offer letter.
 * @returns Sanitized offer letter text.
 */
export function sanitizeOfferInput(raw: string): string {
  return sanitizeText(raw, MAX_OFFER_TEXT_LENGTH);
}

/**
 * @file src/core/sanitize.ts
 * Input sanitization, email verification, and currency parsing utilities.
 * Enforces clean input without corrupting user text or HTML entity encoding.
 */

import type { CurrencyCode } from '../types';

export const MAX_DEFAULT_TEXT_LENGTH = 5000;
export const MAX_OFFER_TEXT_LENGTH = 50000;

const CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const HTML_TAG_REGEX = /<[^>]*>/g;
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Strips HTML tags and control characters, trims whitespace, and caps length.
 * Does NOT perform HTML entity encoding since React safely escapes output on render.
 *
 * @param input - The untrusted text input (names, company, role, email, reason).
 * @param maxLength - Maximum permitted character length.
 * @returns Cleaned string without HTML tags or control characters.
 */
export function sanitizeText(input: string, maxLength = MAX_DEFAULT_TEXT_LENGTH): string {
  if (!input || typeof input !== 'string') {
    return '';
  }

  return input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(HTML_TAG_REGEX, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Strips control characters (preserving \n and \t) and caps length at 50,000 characters.
 * Does NOT strip HTML tags or entity encode, preserving user-typed offer text and <email> notations.
 *
 * @param raw - The raw text of the offer letter.
 * @returns Safe offer letter text capped at 50,000 characters.
 */
export function cleanOfferText(raw: string): string {
  if (!raw || typeof raw !== 'string') {
    return '';
  }

  return raw.replace(CONTROL_CHARS_REGEX, '').slice(0, MAX_OFFER_TEXT_LENGTH);
}

/**
 * Backward compatibility alias for cleanOfferText.
 */
export function sanitizeOfferInput(raw: string): string {
  return cleanOfferText(raw);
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
 * Detects the primary currency symbol or ISO code in offer compensation text.
 * Supports INR (₹), USD ($), GBP (£), and EUR (€).
 *
 * @param raw - Raw offer text or salary string.
 * @returns Detected `CurrencyCode` or null if none found.
 */
export function detectCurrency(raw: string): CurrencyCode | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }

  if (/₹|\binr\b|\blpa\b|\blakhs?\b|\blacs?\b|\brs\.?\b/i.test(raw)) {
    return 'INR';
  }
  if (/\$|\busd\b/i.test(raw)) {
    return 'USD';
  }
  if (/£|\bgbp\b/i.test(raw)) {
    return 'GBP';
  }
  if (/€|\beur\b/i.test(raw)) {
    return 'EUR';
  }

  return null;
}

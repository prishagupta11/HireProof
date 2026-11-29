import { describe, it, expect } from 'vitest';
import {
  sanitizeText,
  isValidEmail,
  parseMoney,
  cleanOfferText,
  sanitizeOfferInput,
} from '../src/core/sanitize';
import { normalizeOfferText, sha256Hex } from '../src/core/hash';
import { extractMetadata } from '../src/core/extractMetadata';

describe('Sanitization & Data Validation', () => {
  it('neutralizes malicious XSS payloads by stripping script tags without entity encoding', () => {
    const scriptPayload = '<script>alert("xss")</script>Hello World';
    const sanitizedScript = sanitizeText(scriptPayload);
    expect(sanitizedScript).not.toContain('<script>');
    expect(sanitizedScript).toContain('Hello World');

    const imgPayload = '<img src=x onerror=alert(1)>Offer Letter';
    const sanitizedImg = sanitizeText(imgPayload);
    expect(sanitizedImg).not.toContain('<img');
    expect(sanitizedImg).not.toContain('onerror');
    expect(sanitizedImg).toContain('Offer Letter');
  });

  it('preserves quotes and ampersands without HTML entity encoding (&, <, >, ", \')', () => {
    const raw = `Tom & Jerry "quotes" 'single'`;
    const cleaned = sanitizeText(raw);
    expect(cleaned).toBe(`Tom & Jerry "quotes" 'single'`);
    expect(cleaned).not.toContain('&amp;');
    expect(cleaned).not.toContain('&quot;');
    expect(cleaned).not.toContain('&#39;');
  });

  it('regression: typing round-trip stays byte-identical and preserves <email> format', async () => {
    const rawInput = `Company's R&D "Pvt" <hr@infosys.com>`;
    // Offer text is untouched by cleanOfferText
    const processed = cleanOfferText(rawInput);
    expect(processed).toBe(rawInput);

    // Hash matches normalizeOfferText of original
    const hashOriginal = await sha256Hex(normalizeOfferText(rawInput));
    const hashProcessed = await sha256Hex(normalizeOfferText(processed));
    expect(hashProcessed).toBe(hashOriginal);

    // extractMetadata successfully extracts email from <hr@infosys.com>
    const meta = extractMetadata(rawInput);
    expect(meta.recruiterEmail).toBe('hr@infosys.com');
  });

  it('enforces maximum character length boundaries', () => {
    const longString = 'a'.repeat(6000);
    const sanitized = sanitizeText(longString, 500);
    expect(sanitized).toHaveLength(500);

    const offerLong = 'b'.repeat(60000);
    const sanitizedOffer = sanitizeOfferInput(offerLong);
    expect(sanitizedOffer).toHaveLength(50000);
  });

  it('validates standard email formats accurately', () => {
    expect(isValidEmail('recruiter@google.com')).toBe(true);
    expect(isValidEmail('talent.acquisition+tech@company.co.in')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidEmail('@missinguser.com')).toBe(false);
    expect(isValidEmail('missingdomain@')).toBe(false);
    expect(isValidEmail('spaces in@email.com')).toBe(false);
  });

  it('parses diverse Indian and international salary formats to LPA', () => {
    expect(parseMoney('18 LPA')).toBe(18);
    expect(parseMoney('18.5 lakhs')).toBe(18.5);
    expect(parseMoney('₹ 1,800,000')).toBe(18);
    expect(parseMoney('25,00,000 per annum')).toBe(25);
    expect(parseMoney('INR 30,00,000/- per annum')).toBe(30);
    expect(parseMoney('invalid salary')).toBeNull();
  });
});

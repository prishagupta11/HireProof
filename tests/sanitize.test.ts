import { describe, it, expect } from 'vitest';
import {
  sanitizeText,
  isValidEmail,
  parseMoney,
  sanitizeOfferInput,
} from '../src/core/sanitize';

describe('Sanitization & Data Validation', () => {
  it('neutralizes malicious XSS payloads including script tags and onerror handlers', () => {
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

  it('escapes HTML special characters (&, <, >, ", \')', () => {
    const raw = `Tom & Jerry <cartoon> "quotes" 'single'`;
    const escaped = sanitizeText(raw);
    expect(escaped).toContain('&amp;');
    expect(escaped).toContain('&quot;');
    expect(escaped).toContain('&#39;');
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

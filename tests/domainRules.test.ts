import { describe, it, expect } from 'vitest';
import {
  getEmailDomain,
  normalizeHomoglyphs,
  levenshteinDistance,
  isLookalikeDomain,
  evaluateRecruiterDomain,
  FREE_EMAIL_DOMAINS,
} from '../src/core/domainRules';
import { OFFICIAL_DOMAINS } from '../src/data/seed';

describe('Domain Rules & Homoglyph Lookalike Detection', () => {
  it('extracts domain correctly from email strings', () => {
    expect(getEmailDomain('recruiter@google.com')).toBe('google.com');
    expect(getEmailDomain('HR@INFOSYS.COM')).toBe('infosys.com');
    expect(getEmailDomain('invalid-email')).toBe('');
  });

  it('normalizes homoglyphs: 0->o, 1->l, 3->e, 5->s, rn->m, vv->w and strips hyphens', () => {
    expect(normalizeHomoglyphs('g00gle')).toBe('google');
    expect(normalizeHomoglyphs('micr0s0ft')).toBe('microsoft');
    expect(normalizeHomoglyphs('app1e')).toBe('apple');
    expect(normalizeHomoglyphs('amarnon')).toBe('amamon');
    expect(normalizeHomoglyphs('vvork')).toBe('work');
    expect(normalizeHomoglyphs('g00gle-hr')).toBe('googlehr');
  });

  it('computes Levenshtein distance accurately', () => {
    expect(levenshteinDistance('kitten', 'sitting')).toBe(3);
    expect(levenshteinDistance('google', 'google')).toBe(0);
    expect(levenshteinDistance('google', 'gogle')).toBe(1);
    expect(levenshteinDistance('google', 'goggle')).toBe(1);
  });

  it('detects typosquatting lookalike domains for google.com', () => {
    expect(isLookalikeDomain('g00gle-hr.com', 'google.com')).toBe(true);
    expect(isLookalikeDomain('g00gle.com', 'google.com')).toBe(true);
    expect(isLookalikeDomain('google-careers.com', 'google.com')).toBe(true);
    expect(isLookalikeDomain('google.com', 'google.com')).toBe(false); // Exact match is legitimate
  });

  it('regression: correctly differentiates legitimate domains vs lookalikes', () => {
    // NOT flagged:
    expect(isLookalikeDomain('google.co.in', 'google.com')).toBe(false);
    expect(isLookalikeDomain('careers.google.com', 'google.com')).toBe(false);
    expect(isLookalikeDomain('infosys.co.in', 'infosys.com')).toBe(false);
    expect(isLookalikeDomain('metadata.com', 'google.com')).toBe(false);
    expect(isLookalikeDomain('flipkartlogistics.com', 'flipkart.com')).toBe(false);

    // FLAGGED:
    expect(isLookalikeDomain('g00gle-hr.com', 'google.com')).toBe(true);
    expect(isLookalikeDomain('rnicrosoft.com', 'microsoft.com')).toBe(true);
    expect(isLookalikeDomain('google-careers.com', 'google.com')).toBe(true);
  });

  it('identifies free email domains correctly', () => {
    expect(FREE_EMAIL_DOMAINS.has('gmail.com')).toBe(true);
    expect(FREE_EMAIL_DOMAINS.has('yahoo.com')).toBe(true);
    expect(FREE_EMAIL_DOMAINS.has('google.com')).toBe(false);
  });

  it('evaluates recruiter domains against official whitelist', () => {
    // Official match
    const legit = evaluateRecruiterDomain('recruitment@google.com', 'Google', OFFICIAL_DOMAINS);
    expect(legit.ruleId).toBe('DOMAIN_OFFICIAL_MATCH');
    expect(legit.pointsDeducted).toBe(0);

    // Free mail
    const freeMail = evaluateRecruiterDomain('recruiter@gmail.com', 'Google', OFFICIAL_DOMAINS);
    expect(freeMail.ruleId).toBe('DOMAIN_FREE_MAIL');
    expect(freeMail.pointsDeducted).toBe(35);

    // Lookalike
    const lookalike = evaluateRecruiterDomain('hr@g00gle-hr.com', 'Google', OFFICIAL_DOMAINS);
    expect(lookalike.ruleId).toBe('DOMAIN_LOOKALIKE');
    expect(lookalike.pointsDeducted).toBe(45);

    // Domain mismatch
    const mismatch = evaluateRecruiterDomain('recruiter@someotherfirm.com', 'Google', OFFICIAL_DOMAINS);
    expect(mismatch.ruleId).toBe('DOMAIN_MISMATCH');
    expect(mismatch.pointsDeducted).toBe(30);
  });
});

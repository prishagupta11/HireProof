/**
 * @file tests/hardening.test.ts
 * Comprehensive unit & regression tests for detection engine hardening:
 *  - Scam-language rules (payment request -50 critical, messaging-only, no-interview, urgency, max -30 warn cap)
 *  - Unknown companies (DOMAIN_UNVERIFIABLE -15 + company-token similarity)
 *  - Verdict wording ("No red flags found") & UNABLE_TO_CHECK_ITEMS
 *  - 5-word shingle Jaccard near-duplicates (NEAR_DUPLICATE -25 + differing fields)
 *  - Bundled PDF text extraction with minimal PDF fixture
 *  - Multi-currency detection (₹, $, £, €) & INR-only benchmarking
 */

import { describe, it, expect } from 'vitest';
import {
  evaluateScamLanguage,
  PENALTY_SCAM_PAYMENT_REQUEST,
  PENALTY_SCAM_MESSAGING_ONLY,
  PENALTY_SCAM_NO_INTERVIEW,
  PENALTY_SCAM_URGENCY,
  MAX_SCAM_WARN_PENALTY,
} from '../src/core/scamLanguage';
import { evaluateRecruiterDomain, checkCompanyDomainSimilarity } from '../src/core/domainRules';
import {
  runVerification,
  PENALTY_DOMAIN_UNVERIFIABLE,
  getLeadingVerdictSentence,
} from '../src/core/detection';
import {
  computeWordShingles,
  computeJaccardSimilarity,
  PENALTY_NEAR_DUPLICATE,
} from '../src/core/shingles';
import { extractTextFromPdfBytes } from '../src/core/pdfExtract';
import { detectCurrency } from '../src/core/sanitize';
import { evaluateCompensation } from '../src/core/benchmarks';
import { extractMetadata } from '../src/core/extractMetadata';
import { getVerdictDisplay, UNABLE_TO_CHECK_ITEMS } from '../src/core/ruleCopy';
import { DEMO_RAW_TEXTS, OFFICIAL_DOMAINS, INITIAL_OFFERS } from '../src/data/seed';
import type { OfferItem, VerificationContext } from '../src/types';

/** Builds a minimal valid 1-page PDF byte buffer containing the given ASCII text. */
function buildMinimalPdfBuffer(text: string): ArrayBuffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf).buffer;
}

describe('Hardening: Scam Language, Unknown Companies, Near-Duplicates, PDF & Currency', () => {
  const emptyContext: VerificationContext = {
    existingOffers: [],
    officialDomains: OFFICIAL_DOMAINS,
    blacklistEntries: [],
    fraudReports: [],
  };

  it('detects payment request scam language (-50 critical) and caps verdict at High Risk', () => {
    const text =
      'Offer from Acme Corp. Please pay a refundable security deposit of Rs 5000 via UPI before joining.';
    const findings = evaluateScamLanguage(text);
    const payFinding = findings.find((f) => f.ruleId === 'SCAM_PAYMENT_REQUEST');
    expect(payFinding).toBeDefined();
    expect(payFinding?.severity).toBe('critical');
    expect(payFinding?.pointsDeducted).toBe(PENALTY_SCAM_PAYMENT_REQUEST);

    const res = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle + '\nNote: A refundable processing fee of Rs 2500 is required.',
        offerHash: 'scam-pay-hash-001',
        metadata: extractMetadata(DEMO_RAW_TEXTS.genuineGoogle),
      },
      emptyContext
    );
    expect(res.verdict).toBe('High Risk');
    expect(res.trustScore).toBeLessThanOrEqual(39);
  });

  it('detects messaging-only, no-interview, and urgency scam patterns and caps warn rules at -30', () => {
    const fMsg = evaluateScamLanguage('Please reply only via Telegram @hr_recruiter.');
    expect(fMsg[0].ruleId).toBe('SCAM_MESSAGING_ONLY');
    expect(fMsg[0].pointsDeducted).toBe(PENALTY_SCAM_MESSAGING_ONLY);

    const fNoInt = evaluateScamLanguage('Direct selection without interview for qualified applicants.');
    expect(fNoInt[0].ruleId).toBe('SCAM_NO_INTERVIEW');
    expect(fNoInt[0].pointsDeducted).toBe(PENALTY_SCAM_NO_INTERVIEW);

    const fUrg = evaluateScamLanguage('You must accept within 24 hours or the offer will be cancelled.');
    expect(fUrg[0].ruleId).toBe('SCAM_URGENCY');
    expect(fUrg[0].pointsDeducted).toBe(PENALTY_SCAM_URGENCY);

    const combined = evaluateScamLanguage(
      'Contact only via WhatsApp. Direct selection without interview. Accept within 24 hours.'
    );
    expect(combined.length).toBe(3);
    const totalWarn = combined.reduce((sum, f) => sum + f.pointsDeducted, 0);
    expect(totalWarn).toBe(MAX_SCAM_WARN_PENALTY);
  });

  it('flags unknown companies with DOMAIN_UNVERIFIABLE (-15) and checks company-token similarity', () => {
    const simCheck = checkCompanyDomainSimilarity('NovaTech Labs Pvt Ltd', 'novatech.io');
    expect(simCheck.isSimilar).toBe(true);

    const dissimCheck = checkCompanyDomainSimilarity('NovaTech Labs Pvt Ltd', 'unrelated-mail.biz');
    expect(dissimCheck.isSimilar).toBe(false);

    const finding = evaluateRecruiterDomain('hr@novatech.io', 'NovaTech Labs Pvt Ltd', OFFICIAL_DOMAINS);
    expect(finding.ruleId).toBe('DOMAIN_UNVERIFIABLE');
    expect(finding.severity).toBe('warn');
    expect(finding.pointsDeducted).toBe(PENALTY_DOMAIN_UNVERIFIABLE);
    expect(finding.message).toContain("We could not verify this company's official domain.");
  });

  it('uses "No red flags found" verdict wording and provides UNABLE_TO_CHECK_ITEMS', () => {
    expect(getVerdictDisplay('Likely Genuine').label).toBe('No red flags found');
    const cleanRes = runVerification(
      {
        rawText: DEMO_RAW_TEXTS.genuineGoogle,
        offerHash: 'clean-verdict-hash',
        metadata: extractMetadata(DEMO_RAW_TEXTS.genuineGoogle),
      },
      emptyContext
    );
    expect(getLeadingVerdictSentence(cleanRes, extractMetadata(DEMO_RAW_TEXTS.genuineGoogle))).toBe(
      'No red flags found.'
    );
    expect(UNABLE_TO_CHECK_ITEMS.length).toBeGreaterThanOrEqual(3);
  });

  it('detects near-duplicates (>= 0.9 5-word shingle Jaccard) when name, reference, or amount differ', () => {
    const storedOffer: OfferItem = {
      ...INITIAL_OFFERS[0],
      id: 'stored-google-1',
      reference: 'HP-ABCD-1234',
      candidateName: 'Aarav Sharma',
      offerHash: 'stored-hash-1',
      metadata: {
        ...INITIAL_OFFERS[0].metadata,
        baseCtcLpa: 22,
      },
      shingleHashes: computeWordShingles(DEMO_RAW_TEXTS.genuineGoogle),
    };

    // Mutate only candidate name and salary slightly -> >= 90% 5-word shingle overlap
    const mutatedText = DEMO_RAW_TEXTS.genuineGoogle
      .replace('24', '26')
      .replace('Aarav Sharma', 'Vikram Rao');

    const sim = computeJaccardSimilarity(
      computeWordShingles(mutatedText),
      storedOffer.shingleHashes!
    );
    expect(sim).toBeGreaterThanOrEqual(0.9);

    const res = runVerification(
      {
        rawText: mutatedText,
        offerHash: 'mutated-unique-hash-999',
        metadata: extractMetadata(mutatedText),
      },
      { ...emptyContext, existingOffers: [storedOffer] }
    );

    const nearDup = res.findings.find((f) => f.ruleId === 'NEAR_DUPLICATE');
    expect(nearDup).toBeDefined();
    expect(nearDup?.severity).toBe('warn');
    expect(nearDup?.pointsDeducted).toBe(PENALTY_NEAR_DUPLICATE);
    expect(nearDup?.message).toContain('amount');
  });

  it('extracts text from a tiny valid PDF fixture and detects scanned empty PDFs', async () => {
    const pdfBuffer = buildMinimalPdfBuffer('Offer of Employment from Google for Software Engineer');
    const result = await extractTextFromPdfBytes(pdfBuffer);
    expect(result.isScanned).toBe(false);
    expect(result.pagesProcessed).toBe(1);
    expect(result.text).toContain('Offer of Employment from Google');

    const emptyPdfBuffer = buildMinimalPdfBuffer('');
    const scannedResult = await extractTextFromPdfBytes(emptyPdfBuffer);
    expect(scannedResult.isScanned).toBe(true);
  });

  it('detects ₹, $, £, € currencies and skips salary benchmarks without penalty for non-INR', () => {
    expect(detectCurrency('Total CTC: ₹ 24,00,000')).toBe('INR');
    expect(detectCurrency('Base Salary: $140,000 per annum')).toBe('USD');
    expect(detectCurrency('Base Salary: £75,000 per annum')).toBe('GBP');
    expect(detectCurrency('Annual Compensation: €85,000')).toBe('EUR');

    const usdFinding = evaluateCompensation('Software Engineer', 140000, 'USD');
    expect(usdFinding.ruleId).toBe('COMPENSATION_BENCHMARK_UNAVAILABLE');
    expect(usdFinding.pointsDeducted).toBe(0);
    expect(usdFinding.message).toContain('Salary benchmark unavailable for this currency');
  });
});

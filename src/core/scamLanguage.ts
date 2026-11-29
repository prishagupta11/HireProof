/**
 * @file src/core/scamLanguage.ts
 * Linguistic scam-pattern detection engine for recruitment offers.
 * Detects advance-fee / payment requests, messaging-only contact,
 * no-interview hiring, and artificial urgency traps.
 */

import type { Finding } from '../types';

export const PENALTY_SCAM_PAYMENT_REQUEST = 50;
export const PENALTY_SCAM_MESSAGING_ONLY = 15;
export const PENALTY_SCAM_NO_INTERVIEW = 15;
export const PENALTY_SCAM_URGENCY = 15;
export const MAX_SCAM_WARN_PENALTY = 30;

const PAYMENT_REQUEST_PATTERNS: RegExp[] = [
  /\b(?:processing|registration|application|training|onboarding|verification|documentation)\s+(?:fee|fees|charge|charges)\b/i,
  /\b(?:security|refundable)\s+(?:deposit|fee|amount|charge)\b/i,
  /\b(?:laptop|kit|equipment|uniform)\s+(?:charge|charges|fee|fees|deposit)\b/i,
  /\b(?:upi|bank\s+transfer|neft|imps|gpay|phonepe|paytm)\b.*\b(?:fee|deposit|pay|transfer|charge|amount)\b/i,
  /\b(?:pay|transfer|send|remit)\b.{0,40}\b(?:upi|bank\s+transfer|fee|deposit|registration|refundable)\b/i,
];

const MESSAGING_ONLY_PATTERNS: RegExp[] = [
  /\b(?:contact|reach|reply|message|respond|send\s+documents?)\s+(?:only\s+)?(?:via|on|through|at)\s+(?:telegram|whatsapp|t\.me|wa\.me)\b/i,
  /\b(?:telegram|whatsapp)\s*(?:only|id|number|handle|:)\b/i,
  /\b(?:t\.me\/|wa\.me\/)/i,
  /\b(?:reply|contact|send\s+documents?)\s+(?:only\s+)?(?:to|via|at)\s+[a-z0-9._%+-]+@(?:gmail|yahoo|outlook|hotmail|protonmail)\.[a-z]{2,}\b/i,
];

const NO_INTERVIEW_PATTERNS: RegExp[] = [
  /\bno\s+interview(?:\s+required|\s+needed|\s+process)?\b/i,
  /\b(?:hired|selected|shortlisted|joining)\s+without\s+(?:an?\s+)?(?:any\s+)?interview\b/i,
  /\bdirect\s+(?:selection|hiring|joining|offer)\s+without\s+interview\b/i,
];

const URGENCY_PATTERNS: RegExp[] = [
  /\b(?:accept|confirm|respond|reply|pay|join)\s+within\s+(?:24|12|6|48)\s+hours?\b/i,
  /\boffer\s+(?:expires|valid\s+only)\s+(?:today|tonight|within\s+\d+\s+hours?)\b/i,
  /\b(?:immediate|urgent)\s+(?:acceptance|payment|confirmation)\s+required\b/i,
];

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

/**
 * Evaluates raw offer letter text against linguistic scam patterns.
 * - Payment/money requests emit `SCAM_PAYMENT_REQUEST` (critical, -50, caps verdict at High Risk).
 * - Messaging-only, no-interview, and urgency emit warn findings (-15 each, capped at -30 combined).
 *
 * @param rawText - Raw offer letter text.
 * @returns Array of scam-language `Finding` objects.
 */
export function evaluateScamLanguage(rawText: string): Finding[] {
  if (!rawText || typeof rawText !== 'string') {
    return [];
  }

  const findings: Finding[] = [];

  // 1. Payment / money request (critical, -50, never capped by warn budget)
  if (matchesAny(rawText, PAYMENT_REQUEST_PATTERNS)) {
    findings.push({
      ruleId: 'SCAM_PAYMENT_REQUEST',
      severity: 'critical',
      pointsDeducted: PENALTY_SCAM_PAYMENT_REQUEST,
      message:
        'Offer requests upfront money (fee, security deposit, training/kit charge, or UPI/bank transfer). Legitimate employers never charge candidates.',
    });
  }

  // 2. Non-payment warn rules (-15 each, max -30 combined)
  let warnBudgetRemaining = MAX_SCAM_WARN_PENALTY;

  const pushWarnFinding = (ruleId: string, rawPenalty: number, message: string) => {
    const applied = Math.min(rawPenalty, warnBudgetRemaining);
    warnBudgetRemaining -= applied;
    findings.push({
      ruleId,
      severity: 'warn',
      pointsDeducted: applied,
      message,
    });
  };

  if (matchesAny(rawText, MESSAGING_ONLY_PATTERNS)) {
    pushWarnFinding(
      'SCAM_MESSAGING_ONLY',
      PENALTY_SCAM_MESSAGING_ONLY,
      'Recruiter directs communication exclusively through Telegram, WhatsApp, or a free personal email address.'
    );
  }

  if (matchesAny(rawText, NO_INTERVIEW_PATTERNS)) {
    pushWarnFinding(
      'SCAM_NO_INTERVIEW',
      PENALTY_SCAM_NO_INTERVIEW,
      'Offer claims hiring or direct selection with no interview process, a common recruitment scam indicator.'
    );
  }

  if (matchesAny(rawText, URGENCY_PATTERNS)) {
    pushWarnFinding(
      'SCAM_URGENCY',
      PENALTY_SCAM_URGENCY,
      'Offer pressures immediate acceptance or payment within a short deadline (e.g., 24 hours).'
    );
  }

  return findings;
}

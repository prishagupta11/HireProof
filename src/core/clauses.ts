/**
 * @file src/core/clauses.ts
 * Legal and compliance clause detection for employment contracts.
 * Inspects standard contractual safeguards: probation, notice, termination, BGV, etc.
 */

import type { ExtractedClauseResult } from '../types';

export interface ClauseDefinition {
  id: string;
  name: string;
  patterns: RegExp[];
}

export const REQUIRED_CLAUSES: ClauseDefinition[] = [
  {
    id: 'probation_period',
    name: 'Probation Period',
    patterns: [
      /\bprobation(?:ary)?\s*(?:period|clause)?\b/i,
      /\bunder probation\b/i,
      /\bprobation of\s*[0-9]+\s*(?:months?|days?)\b/i,
    ],
  },
  {
    id: 'notice_period',
    name: 'Notice Period',
    patterns: [
      /\bnotice\s*period\b/i,
      /\bnotice\s*of\s*[0-9]+\s*(?:days?|months?)\b/i,
      /\bwritten\s*notice\b/i,
    ],
  },
  {
    id: 'joining_date',
    name: 'Joining Date',
    patterns: [
      /\b(?:date\s*of\s*joining|joining\s*date|commencement\s*date|start\s*date|reporting\s*date)\b/i,
      /\breport\s*(?:for\s*duty|to\s*work)\s*on\b/i,
    ],
  },
  {
    id: 'termination_terms',
    name: 'Termination / Exit Terms',
    patterns: [
      /\btermination(?:\s*of\s*employment)?\b/i,
      /\bexit\s*(?:terms|formalities|policy)\b/i,
      /\bsummary\s*dismissal\b/i,
      /\bterminate\s*(?:this\s*agreement|employment)\b/i,
    ],
  },
  {
    id: 'authorised_signatory',
    name: 'Authorised Signatory',
    patterns: [
      /\b(?:authori[sz]ed\s*signatory|signing\s*authority)\b/i,
      /\bfor\s*and\s*on\s*behalf\s*of\b/i,
      /\b(?:head\s*of\s*hr|director\s*-\s*talent|vice\s*president|human\s*resources\s*manager|managing\s*director)\b/i,
      /\byours\s*(?:sincerely|faithfully|truly)\b/i,
    ],
  },
  {
    id: 'compensation_breakup',
    name: 'Compensation Breakup / Annexure',
    patterns: [
      /\b(?:salary\s*breakup|compensation\s*breakup|annexure\s*[a-z0-9]|structure\s*of\s*ctc|basic\s*salary)\b/i,
      /\b(?:hra|provident\s*fund|pf\s*contribution|special\s*allowance|gratuity)\b/i,
    ],
  },
  {
    id: 'background_verification',
    name: 'Background Verification / Statutory Compliance',
    patterns: [
      /\b(?:background\s*(?:verification|check|screening)|bgv)\b/i,
      /\b(?:reference\s*check|subject\s*to\s*(?:satisfactory|verification))\b/i,
      /\bstatutory\s*compliance\b/i,
    ],
  },
];

/**
 * Evaluates whether standard statutory and employment protection clauses
 * exist within the offer letter.
 *
 * @param text - The raw offer letter content.
 * @returns Object with lists of present and missing clause names.
 */
export function detectClauses(text: string): ExtractedClauseResult {
  const result: ExtractedClauseResult = {
    present: [],
    missing: [],
  };

  if (!text) {
    result.missing = REQUIRED_CLAUSES.map((c) => c.name);
    return result;
  }

  for (const clause of REQUIRED_CLAUSES) {
    const isPresent = clause.patterns.some((pattern) => pattern.test(text));
    if (isPresent) {
      result.present.push(clause.name);
    } else {
      result.missing.push(clause.name);
    }
  }

  return result;
}

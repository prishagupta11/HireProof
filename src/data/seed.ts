/**
 * @file src/data/seed.ts
 * Seed data registry containing 6 realistic recruitment offers,
 * official corporate domain whitelist, and initial community fraud blacklist.
 */

import type { BlacklistEntry, FraudReport, OfferItem } from '../types';
import { BENCHMARKS } from '../core/benchmarks';

export const OFFICIAL_DOMAINS: Record<string, string[]> = {
  Google: ['google.com', 'alphabet.com'],
  Infosys: ['infosys.com'],
  Microsoft: ['microsoft.com'],
  Amazon: ['amazon.com', 'amazon.in'],
  'Tata Consultancy Services': ['tcs.com'],
  Wipro: ['wipro.com'],
  Flipkart: ['flipkart.com'],
  Meta: ['meta.com'],
};

export const DEMO_RAW_TEXTS = {
  genuineGoogle: `OFFER OF EMPLOYMENT
Company: Google India Private Limited
Position: Software Engineer
Cost to Company: 24 LPA
Joining Bonus: 4 LPA
Date of Issue: 15/03/2026
Joining Date: 01/05/2026

We are pleased to appoint you as Software Engineer at Google India Private Limited.
Probation Period: You will be under probation for a period of 3 months.
Notice Period: Standard notice of 60 days written notice period applies.
Termination: Standard exit terms and termination of employment conditions.
Authorised Signatory: Yours sincerely, Head of HR (recruitment@google.com)
Compensation Breakup: Annexure A provides details on Basic Salary, HRA, and Provident Fund.
Background Verification: This offer is subject to satisfactory reference check and statutory compliance.`,

  genuineInfosys: `OFFER OF EMPLOYMENT
Company: Infosys Limited
Position: Senior Software Engineer
Cost to Company: 18 LPA
Joining Bonus: 2 LPA
Date of Issue: 10/02/2026
Joining Date: 15/04/2026

We are pleased to appoint you as Senior Software Engineer at Infosys Limited.
Probation Period: 6 months probation period from commencement date.
Notice Period: Standard notice of 90 days written notice period.
Termination: Standard termination of employment terms apply.
Authorised Signatory: Authorized Signatory, Talent Acquisition (careers@infosys.com)
Compensation Breakup: Annexure structure of CTC with Basic Salary, PF contribution, and allowances.
Background Verification: Subject to satisfactory background verification and reference check.`,

  freemailAmazon: `OFFER OF EMPLOYMENT
Company: Amazon India Development Center
Position: Backend Developer
Cost to Company: 16 LPA
Date of Issue: 20/03/2026
Joining Date: 10/05/2026

We are pleased to offer you the position of Backend Developer.
Probation Period: 3 months under probation.
Notice Period: 30 days notice period.
Termination: Standard termination exit terms.
Authorised Signatory: For and on behalf of Amazon Hiring Team, contact amazon.hiring.team@gmail.com
Compensation Breakup: Annexure with basic salary and allowances.
Background Verification: Reference check required.`,

  lookalikeGoogle: `OFFER OF EMPLOYMENT
Company: Google
Position: Software Engineer
Cost to Company: 22 LPA
Date of Issue: 18/03/2026
Joining Date: 01/06/2026

We are pleased to appoint you as Software Engineer at Google.
Probation Period: 3 months probation period.
Notice Period: 60 days notice period.
Termination: Standard termination of employment terms.
Authorised Signatory: Head of HR (hr@g00gle-hr.com)
Compensation Breakup: Detailed salary breakup in Annexure.
Background Verification: Subject to background check and verification.`,

  outlierMicrosoft: `OFFER OF EMPLOYMENT
Company: Microsoft
Position: Software Engineer
Cost to Company: 95 LPA
Joining Bonus: 20 LPA
Date of Issue: 12/03/2026
Joining Date: 01/05/2026

We are pleased to appoint you as Software Engineer at Microsoft.
Probation Period: 3 months probation period.
Notice Period: 30 days notice period.
Termination: Standard termination of employment terms.
Authorised Signatory: Yours faithfully, Talent Acquisition (hr@microsoft.com)
Compensation Breakup: Annexure includes base salary and stock grants.
Background Verification: Subject to standard background verification.`,
};

export const DEMO_HASHES = {
  genuineGoogle: 'd47f0ad821b6c99b5f888765d4ed6d47c1633fb11f23a932af92c0c834c03865',
  genuineInfosys: 'ed9d1e2392352b8fc2503b2f07c37617d11f4c386b2b03249a253d73651d7df1',
  freemailAmazon: '32e519e001113c2e83e998f6b23e3c44f485486de4528521cff1e3eb567d46aa',
  lookalikeGoogle: 'e34506530f4e45190e8525c0ab91d22962bfc7de85c8b04de9591f780fec375f',
  outlierMicrosoft: '305a6c40c3610045bb6201d8514e5d4706ee3fbf7ebe9e7046d67ef9f92da324',
};

export const SEED_FRAUD_REPORTS: FraudReport[] = [
  {
    id: 'rep-seed-01',
    target: 'scam-recruiter@quickjobs-india.net',
    targetType: 'email',
    reason: 'Demanded ₹15,000 security deposit for laptop courier before issuing joining letter.',
    evidenceHash: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
    reporterRole: 'candidate',
    timestamp: '2026-03-01T10:00:00.000Z',
    status: 'Verified Fraud',
  },
  {
    id: 'rep-seed-02',
    target: 'scam-recruiter@quickjobs-india.net',
    targetType: 'email',
    reason: 'Sent fake appointment letter with forged signature of MNC director.',
    evidenceHash: 'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1',
    reporterRole: 'candidate',
    timestamp: '2026-03-03T14:30:00.000Z',
    status: 'Verified Fraud',
  },
  {
    id: 'rep-seed-03',
    target: 'scam-recruiter@quickjobs-india.net',
    targetType: 'email',
    reason: 'HR confirmed company has no affiliation with this domain or agency.',
    evidenceHash: 'c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2',
    reporterRole: 'hr',
    timestamp: '2026-03-04T09:15:00.000Z',
    status: 'Verified Fraud',
  },
  {
    id: 'rep-seed-04',
    target: 'FakeCorp Placement Solutions',
    targetType: 'company',
    reason: 'Running phishing campaigns promising tier-1 software jobs for upfront fees.',
    evidenceHash: 'd4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3',
    reporterRole: 'candidate',
    timestamp: '2026-03-05T11:20:00.000Z',
    status: 'Verified Fraud',
  },
  {
    id: 'rep-seed-05',
    target: 'careers@apex-talent-partners.org',
    targetType: 'email',
    reason: 'Unsolicited WhatsApp offer letters without prior interview process.',
    evidenceHash: 'e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4',
    reporterRole: 'candidate',
    timestamp: '2026-03-08T16:45:00.000Z',
    status: 'Under Review',
  },
];

export const SEED_BLACKLIST_ENTRIES: BlacklistEntry[] = [
  {
    target: 'scam-recruiter@quickjobs-india.net',
    targetType: 'email',
    status: 'Verified Fraud',
    reportCount: 3,
    evidenceHashes: [
      'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
      'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1',
      'c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2',
    ],
    reports: SEED_FRAUD_REPORTS.slice(0, 3),
    ecosystemRisk: 95,
    lastUpdated: '2026-03-04T09:15:00.000Z',
  },
  {
    target: 'FakeCorp Placement Solutions',
    targetType: 'company',
    status: 'Verified Fraud',
    reportCount: 1,
    evidenceHashes: ['d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3'],
    reports: [SEED_FRAUD_REPORTS[3]],
    ecosystemRisk: 85,
    lastUpdated: '2026-03-05T11:20:00.000Z',
  },
  {
    target: 'careers@apex-talent-partners.org',
    targetType: 'email',
    status: 'Under Review',
    reportCount: 1,
    evidenceHashes: ['e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4'],
    reports: [SEED_FRAUD_REPORTS[4]],
    ecosystemRisk: 45,
    lastUpdated: '2026-03-08T16:45:00.000Z',
  },
];

export const INITIAL_OFFERS: OfferItem[] = [
  {
    id: 'offer-google-01',
    candidateName: 'Aarav Sharma',
    rawText: DEMO_RAW_TEXTS.genuineGoogle,
    offerHash: DEMO_HASHES.genuineGoogle,
    fileType: 'text',
    fileName: 'Google_SWE_Offer.txt',
    metadata: {
      company: 'Google',
      role: 'Software Engineer',
      baseCtcLpa: 24,
      bonusLpa: 4,
      recruiterEmail: 'recruitment@google.com',
      issueDate: '15/03/2026',
      confidence: {
        company: 0.95,
        role: 0.95,
        baseCtcLpa: 0.95,
        bonusLpa: 0.8,
        recruiterEmail: 0.95,
        issueDate: 0.95,
      },
    },
    consent: {
      maskName: true,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    },
    verificationResult: {
      trustScore: 100,
      verdict: 'Likely Genuine',
      findings: [
        {
          ruleId: 'DOMAIN_OFFICIAL_MATCH',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Verified official domain: "@google.com" matches the authorized registry for Google.',
        },
        {
          ruleId: 'COMPENSATION_NORMAL',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Compensation of ₹24 LPA is aligned with industry benchmarks (₹6-₹35 LPA, Median: ₹16 LPA).',
        },
        {
          ruleId: 'ALL_CLAUSES_PRESENT',
          severity: 'info',
          pointsDeducted: 0,
          message: 'All 7 standard statutory and employment protection clauses are present.',
        },
      ],
    },
    createdAt: '2026-03-15T10:00:00.000Z',
  },
  {
    id: 'offer-infosys-02',
    candidateName: 'Priya Patel',
    rawText: DEMO_RAW_TEXTS.genuineInfosys,
    offerHash: DEMO_HASHES.genuineInfosys,
    fileType: 'text',
    fileName: 'Infosys_SSE_Offer.txt',
    metadata: {
      company: 'Infosys',
      role: 'Senior Software Engineer',
      baseCtcLpa: 18,
      bonusLpa: 2,
      recruiterEmail: 'careers@infosys.com',
      issueDate: '10/02/2026',
      confidence: {
        company: 0.95,
        role: 0.95,
        baseCtcLpa: 0.95,
        bonusLpa: 0.8,
        recruiterEmail: 0.95,
        issueDate: 0.95,
      },
    },
    consent: {
      maskName: false,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 72,
    },
    verificationResult: {
      trustScore: 100,
      verdict: 'Likely Genuine',
      findings: [
        {
          ruleId: 'DOMAIN_OFFICIAL_MATCH',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Verified official domain: "@infosys.com" matches the authorized registry for Infosys.',
        },
        {
          ruleId: 'COMPENSATION_NORMAL',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Compensation of ₹18 LPA is aligned with industry benchmarks (₹18-₹55 LPA, Median: ₹28 LPA).',
        },
        {
          ruleId: 'ALL_CLAUSES_PRESENT',
          severity: 'info',
          pointsDeducted: 0,
          message: 'All 7 standard statutory and employment protection clauses are present.',
        },
      ],
    },
    createdAt: '2026-03-10T11:00:00.000Z',
  },
  {
    id: 'offer-freemail-03',
    candidateName: 'Rohan Mehra',
    rawText: `[Archived Offer Ref: AMZ-2026-03]\n` + DEMO_RAW_TEXTS.freemailAmazon,
    offerHash: '32e519e001113c2e83e998f6b23e3c44f485486de4528521cff1e3eb567d46ff',
    fileType: 'text',
    fileName: 'Amazon_Backend_Letter.txt',
    metadata: {
      company: 'Amazon',
      role: 'Backend Developer',
      baseCtcLpa: 16,
      bonusLpa: null,
      recruiterEmail: 'amazon.hiring.team@gmail.com',
      issueDate: '20/03/2026',
      confidence: {
        company: 0.9,
        role: 0.9,
        baseCtcLpa: 0.9,
        bonusLpa: 0,
        recruiterEmail: 0.95,
        issueDate: 0.9,
      },
    },
    consent: {
      maskName: true,
      maskJoiningDate: true,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    },
    verificationResult: {
      trustScore: 65,
      verdict: 'Caution',
      findings: [
        {
          ruleId: 'DOMAIN_FREE_MAIL',
          severity: 'critical',
          pointsDeducted: 35,
          message: 'Recruiter uses a free public email provider (@gmail.com) instead of an official corporate domain.',
        },
        {
          ruleId: 'COMPENSATION_NORMAL',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Compensation of ₹16 LPA is aligned with industry benchmarks (₹6-₹35 LPA, Median: ₹16 LPA).',
        },
        {
          ruleId: 'ALL_CLAUSES_PRESENT',
          severity: 'info',
          pointsDeducted: 0,
          message: 'All 7 standard statutory and employment protection clauses are present.',
        },
      ],
    },
    createdAt: '2026-03-20T14:00:00.000Z',
  },
  {
    id: 'offer-lookalike-04',
    candidateName: 'Vikram Sengupta',
    rawText: `[Archived Offer Ref: GGL-2026-04]\n` + DEMO_RAW_TEXTS.lookalikeGoogle,
    offerHash: 'e34506530f4e45190e8525c0ab91d22962bfc7de85c8b04de9591f780fec37ff',
    fileType: 'text',
    fileName: 'Google_SWE_Candidate_Letter.txt',
    metadata: {
      company: 'Google',
      role: 'Software Engineer',
      baseCtcLpa: 22,
      bonusLpa: null,
      recruiterEmail: 'hr@g00gle-hr.com',
      issueDate: '18/03/2026',
      confidence: {
        company: 0.95,
        role: 0.95,
        baseCtcLpa: 0.95,
        bonusLpa: 0,
        recruiterEmail: 0.95,
        issueDate: 0.95,
      },
    },
    consent: {
      maskName: true,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    },
    verificationResult: {
      trustScore: 55,
      verdict: 'Caution',
      findings: [
        {
          ruleId: 'DOMAIN_LOOKALIKE',
          severity: 'critical',
          pointsDeducted: 45,
          message: 'Suspicious lookalike domain detected: "@g00gle-hr.com" mimics official corporate domain "@google.com" (Google).',
        },
        {
          ruleId: 'COMPENSATION_NORMAL',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Compensation of ₹22 LPA is aligned with industry benchmarks (₹6-₹35 LPA, Median: ₹16 LPA).',
        },
        {
          ruleId: 'ALL_CLAUSES_PRESENT',
          severity: 'info',
          pointsDeducted: 0,
          message: 'All 7 standard statutory and employment protection clauses are present.',
        },
      ],
    },
    createdAt: '2026-03-18T09:30:00.000Z',
  },
  {
    id: 'offer-outlier-05',
    candidateName: 'Neha Verma',
    rawText: `[Archived Offer Ref: MSFT-2026-05]\n` + DEMO_RAW_TEXTS.outlierMicrosoft,
    offerHash: '305a6c40c3610045bb6201d8514e5d4706ee3fbf7ebe9e7046d67ef9f92da3ff',
    fileType: 'text',
    fileName: 'Microsoft_Offer_Letter.txt',
    metadata: {
      company: 'Microsoft',
      role: 'Software Engineer',
      baseCtcLpa: 95,
      bonusLpa: 20,
      recruiterEmail: 'hr@microsoft.com',
      issueDate: '12/03/2026',
      confidence: {
        company: 0.95,
        role: 0.95,
        baseCtcLpa: 0.95,
        bonusLpa: 0.85,
        recruiterEmail: 0.95,
        issueDate: 0.95,
      },
    },
    consent: {
      maskName: true,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    },
    verificationResult: {
      trustScore: 80,
      verdict: 'Likely Genuine',
      findings: [
        {
          ruleId: 'DOMAIN_OFFICIAL_MATCH',
          severity: 'info',
          pointsDeducted: 0,
          message: 'Verified official domain: "@microsoft.com" matches the authorized registry for Microsoft.',
        },
        {
          ruleId: 'COMPENSATION_OUTLIER_HIGH',
          severity: 'warn',
          pointsDeducted: 20,
          message: 'Unrealistic compensation outlier: Offered ₹95 LPA is 5.9x the industry median (₹16 LPA for Software Engineer). Often associated with advance-fee employment scams.',
        },
        {
          ruleId: 'ALL_CLAUSES_PRESENT',
          severity: 'info',
          pointsDeducted: 0,
          message: 'All 7 standard statutory and employment protection clauses are present.',
        },
      ],
    },
    createdAt: '2026-03-12T16:00:00.000Z',
  },
  {
    id: 'offer-duplicate-06',
    candidateName: 'Rajesh Nair',
    rawText: DEMO_RAW_TEXTS.genuineGoogle,
    offerHash: DEMO_HASHES.genuineGoogle,
    fileType: 'text',
    fileName: 'Google_SWE_Reupload.txt',
    metadata: {
      company: 'Google',
      role: 'Software Engineer',
      baseCtcLpa: 24,
      bonusLpa: 4,
      recruiterEmail: 'recruitment@google.com',
      issueDate: '15/03/2026',
      confidence: {
        company: 0.95,
        role: 0.95,
        baseCtcLpa: 0.95,
        bonusLpa: 0.8,
        recruiterEmail: 0.95,
        issueDate: 0.95,
      },
    },
    consent: {
      maskName: true,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    },
    verificationResult: {
      trustScore: 10,
      verdict: 'Duplicate',
      findings: [
        {
          ruleId: 'EXACT_DUPLICATE_HASH',
          severity: 'critical',
          pointsDeducted: 90,
          message: 'Exact duplicate offer hash detected in portal repository. This offer letter matches an existing record.',
        },
      ],
    },
    createdAt: '2026-03-21T08:00:00.000Z',
  },
];

export interface DemoScenario {
  id: string;
  label: string;
  description: string;
  category: 'Genuine' | 'Lookalike' | 'Free-mail' | 'Outlier' | 'Duplicate';
  rawText: string;
  candidateName: string;
  fileName: string;
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'demo-genuine-google',
    label: '1. Genuine Offer (Google)',
    description: 'Authentic offer from verified corporate domain google.com with standard salary and clauses.',
    category: 'Genuine',
    rawText: DEMO_RAW_TEXTS.genuineGoogle,
    candidateName: 'Aarav Sharma',
    fileName: 'Google_SWE_Offer.txt',
  },
  {
    id: 'demo-genuine-infosys',
    label: '2. Genuine Offer (Infosys)',
    description: 'Authentic offer from verified corporate domain infosys.com with normal salary band.',
    category: 'Genuine',
    rawText: DEMO_RAW_TEXTS.genuineInfosys,
    candidateName: 'Priya Patel',
    fileName: 'Infosys_SSE_Offer.txt',
  },
  {
    id: 'demo-freemail-amazon',
    label: '3. Free-Mail Recruiter (Amazon)',
    description: 'Impersonates Amazon but recruiter uses free @gmail.com address (-35 point deduction).',
    category: 'Free-mail',
    rawText: DEMO_RAW_TEXTS.freemailAmazon,
    candidateName: 'Rohan Mehra',
    fileName: 'Amazon_Backend_Letter.txt',
  },
  {
    id: 'demo-lookalike-google',
    label: '4. Lookalike Domain (g00gle-hr.com)',
    description: 'Typosquatting spoofing Google with homoglyph 00 and -hr domain (-45 point deduction).',
    category: 'Lookalike',
    rawText: DEMO_RAW_TEXTS.lookalikeGoogle,
    candidateName: 'Vikram Sengupta',
    fileName: 'Google_Fake_HR.txt',
  },
  {
    id: 'demo-outlier-microsoft',
    label: '5. CTC Outlier (Microsoft ₹95 LPA)',
    description: 'Unrealistic 5.9x median salary for junior SWE, common bait in advance-fee scams (-20 point deduction).',
    category: 'Outlier',
    rawText: DEMO_RAW_TEXTS.outlierMicrosoft,
    candidateName: 'Neha Verma',
    fileName: 'Microsoft_Outlier_Offer.txt',
  },
  {
    id: 'demo-duplicate-google',
    label: '6. Duplicate Offer Hash',
    description: 'Re-uploading Google offer generates identical SHA-256 fingerprint; capped at 10 score.',
    category: 'Duplicate',
    rawText: DEMO_RAW_TEXTS.genuineGoogle,
    candidateName: 'Rajesh Nair',
    fileName: 'Google_Duplicate_Offer.txt',
  },
];

export { BENCHMARKS };

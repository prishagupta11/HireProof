/**
 * @file src/types/index.ts
 * Unified TypeScript type definitions for OfferTrust.
 */

export type Role = 'candidate' | 'hr' | 'auditor';

export type AccountType = 'candidate' | 'hr';

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  accountType: AccountType;
  company?: string;
  saltHex: string;
  passwordHashHex: string;
  createdAt: string;
}

export interface AuthSession {
  user: {
    id: string;
    fullName: string;
    email: string;
    accountType: AccountType;
    company?: string;
    createdAt?: string;
    photoURL?: string;
    isGoogle?: boolean;
    isGuest?: boolean;
  };
  isSample?: boolean;
  isGuest?: boolean;
  isGoogle?: boolean;
  expiresAt: number;
  lastActivityAt: number;
}

export type Action =
  | 'upload_offer'
  | 'verify_offer'
  | 'configure_consent'
  | 'report_fraud'
  | 'approve_sign'
  | 'audit_discrepancies'
  | 'confirm_fraud'
  | 'view_benchmarks'
  | 'view_blacklist';

export type Verdict = 'Likely Genuine' | 'Caution' | 'High Risk' | 'Duplicate';

export type FindingSeverity = 'info' | 'warn' | 'critical';

export interface Finding {
  ruleId: string;
  severity: FindingSeverity;
  pointsDeducted: number;
  message: string;
}

export interface VerificationResult {
  trustScore: number;
  verdict: Verdict;
  findings: Finding[];
}

export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'EUR';

export interface OfferMetadata {
  candidateName?: string | null;
  company: string | null;
  role: string | null;
  baseCtcLpa: number | null;
  bonusLpa: number | null;
  currency?: CurrencyCode | null;
  recruiterEmail: string | null;
  issueDate: string | null;
  joiningDate: string | null;
  confidence: Record<string, number>;
}

export interface ExtractedClauseResult {
  present: string[];
  missing: string[];
}

export interface ConsentSettings {
  maskName: boolean;
  maskJoiningDate: boolean;
  benchmarkOnly: boolean;
  expiringLink: boolean;
  linkTtlHours: number;
}

export interface SharedOfferView {
  offerId: string;
  company: string | null;
  role: string | null;
  compensationDisplay: string;
  candidateName: string | null;
  joiningDate: string | null;
  issueDate?: string | null;
  verificationStatus: Verdict;
  trustScore: number;
  isBenchmarkOnly: boolean;
  expiresAt?: string;
}

export interface ExpiringLink {
  id: string;
  offerId: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  revoked?: boolean;
  revokedAt?: string;
}

export type BlacklistStatus =
  | 'Reported'
  | 'Under review'
  | 'Confirmed fraud'
  | 'Dismissed'
  | 'Verified Fraud'
  | 'Under Review';

export interface BlacklistStatusEvent {
  status: BlacklistStatus;
  actor: string;
  timestamp: string;
  reason: string;
}

export interface PublicReply {
  id: string;
  author: string;
  role: string;
  message: string;
  timestamp: string;
}

export interface FraudReport {
  id: string;
  target: string;
  targetType: 'email' | 'company';
  category?: string;
  reason: string;
  incidentDate?: string;
  evidenceHash: string;
  reporterId?: string;
  reporterRole: Role;
  reporterAccountCreatedAt?: string;
  weight?: number;
  timestamp: string;
  status: BlacklistStatus;
}

export interface BlacklistEntry {
  target: string;
  targetType: 'email' | 'company';
  status: BlacklistStatus;
  reportCount: number;
  evidenceHashes: string[];
  reports: FraudReport[];
  statusHistory?: BlacklistStatusEvent[];
  publicReplies?: PublicReply[];
  ecosystemRisk: number;
  lastUpdated: string;
}

export interface CompensationBenchmark {
  role: string;
  minLpa: number;
  medianLpa: number;
  maxLpa: number;
  sampleCount: number;
}

export interface OfficialDomainEntry {
  company: string;
  domains: string[];
}

export interface HrApproval {
  approvedBy: string;
  approvedById?: string;
  approvedByCompany?: string;
  approvedAt: string;
  signature: string;
  publicKeyJwk: JsonWebKey;
  isSampleSignature?: boolean;
}

export interface OfferDiscrepancy {
  flaggedBy: string;
  flaggedById?: string;
  flaggedAt: string;
  reason: string;
}

export interface OfferItem {
  id: string;
  reference?: string;
  ownerId?: string;
  candidateName: string;
  offerHash: string;
  shingleHashes?: string[];
  fileType: 'text' | 'pdf';
  fileName?: string;
  metadata: OfferMetadata;
  consent: ConsentSettings;
  verificationResult: VerificationResult;
  hrApproval?: HrApproval;
  discrepancies?: OfferDiscrepancy[];
  createdAt: string;
}

export interface ReferenceIssuanceDecision {
  status: 'issued' | 'denied';
  reason: string;
  actor: string;
  updatedAt: string;
}

export interface CompanyRegistryEntry {
  company: string;
  officialDomains: string[];
  recruiterEmails: string[];
  issuanceDecisions: Record<string, ReferenceIssuanceDecision>;
}

export interface PublicCompanySummary {
  company: string;
  officialDomains: string[];
  confirmedCount: number;
  deniedCount: number;
}

export interface AppStoreState {
  currentRole: Role;
  offers: OfferItem[];
  blacklistEntries: BlacklistEntry[];
  fraudReports: FraudReport[];
  expiringLinks: ExpiringLink[];
  officialDomains: Record<string, string[]>;
  companyRegistry: CompanyRegistryEntry[];
  hrKeyPair: CryptoKeyPair | null;
  hrPublicKeyJwk: JsonWebKey | null;
}

export interface VerificationContext {
  existingOffers: OfferItem[];
  officialDomains: Record<string, string[]>;
  blacklistEntries: BlacklistEntry[];
  fraudReports: FraudReport[];
  companyRegistry?: CompanyRegistryEntry[];
  joiningDateCandidate?: string | null;
}

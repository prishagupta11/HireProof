/**
 * @file tests/authorization.test.ts
 * Unit tests for HireProof role-based access control (RBAC),
 * ownership isolation, and corporate boundaries.
 */

import { describe, it, expect } from 'vitest';
import { can, canViewOffer, canManageOffer, type AuthContextUser } from '../src/core/rbac';
import type { OfferItem } from '../src/types';

describe('Authorization & Permissions Matrix (src/core/rbac.ts)', () => {
  const candidateUser1: AuthContextUser = {
    id: 'candidate-user-1',
    accountType: 'candidate',
  };

  const candidateUser2: AuthContextUser = {
    id: 'candidate-user-2',
    accountType: 'candidate',
  };

  const hrGoogleUser: AuthContextUser = {
    id: 'hr-google-1',
    accountType: 'hr',
    company: 'Google',
  };

  const hrAmazonUser: AuthContextUser = {
    id: 'hr-amazon-1',
    accountType: 'hr',
    company: 'Amazon',
  };

  const sampleOfferGoogle: OfferItem = {
    id: 'offer-1',
    reference: 'HP-AAAA-1111',
    ownerId: 'candidate-user-1',
    candidateName: 'Candidate One',
    rawText: 'Offer letter from Google...',
    offerHash: 'a'.repeat(64),
    fileType: 'text',
    metadata: {
      company: 'Google',
      role: 'Software Engineer',
      baseCtcLpa: 25,
      bonusLpa: 5,
      recruiterEmail: 'recruiter@google.com',
      issueDate: '01/01/2026',
      joiningDate: '01/02/2026',
      confidence: {},
    },
    consent: {
      maskName: true,
      maskJoiningDate: false,
      benchmarkOnly: false,
      expiringLink: false,
      linkTtlHours: 48,
    },
    verificationResult: {
      verdict: 'Likely Genuine',
      trustScore: 95,
      findings: [],
    },
    createdAt: new Date().toISOString(),
  };

  describe('Core Role Permissions: can(role, action)', () => {
    it('allows candidates to upload, verify, and configure consent, but not sign offers', () => {
      expect(can('candidate', 'upload_offer')).toBe(true);
      expect(can('candidate', 'verify_offer')).toBe(true);
      expect(can('candidate', 'configure_consent')).toBe(true);
      expect(can('candidate', 'report_fraud')).toBe(true);
      expect(can('candidate', 'view_benchmarks')).toBe(true);
      expect(can('candidate', 'view_blacklist')).toBe(true);

      // Denied actions
      expect(can('candidate', 'approve_sign')).toBe(false);
      expect(can('candidate', 'audit_discrepancies')).toBe(false);
      expect(can('candidate', 'confirm_fraud')).toBe(false);
    });

    it('allows HR to approve, audit discrepancies, confirm fraud, and view public ledger', () => {
      expect(can('hr', 'approve_sign')).toBe(true);
      expect(can('hr', 'audit_discrepancies')).toBe(true);
      expect(can('hr', 'confirm_fraud')).toBe(true);
      expect(can('hr', 'verify_offer')).toBe(true);
      expect(can('hr', 'view_benchmarks')).toBe(true);
      expect(can('hr', 'view_blacklist')).toBe(true);

      // Denied actions
      expect(can('hr', 'upload_offer')).toBe(false);
      expect(can('hr', 'configure_consent')).toBe(false);
    });

    it('allows auditors / unauthenticated visitors only to view public transparency data', () => {
      expect(can('auditor', 'view_benchmarks')).toBe(true);
      expect(can('auditor', 'view_blacklist')).toBe(true);
      expect(can('auditor', 'report_fraud')).toBe(true);

      // Denied actions
      expect(can('auditor', 'upload_offer')).toBe(false);
      expect(can('auditor', 'configure_consent')).toBe(false);
      expect(can('auditor', 'approve_sign')).toBe(false);
      expect(can('auditor', 'audit_discrepancies')).toBe(false);
      expect(can('auditor', 'confirm_fraud')).toBe(false);
    });
  });

  describe('Candidate Ownership Isolation', () => {
    it('allows candidate to view and manage their own offer', () => {
      expect(canViewOffer(candidateUser1, sampleOfferGoogle)).toBe(true);
      expect(canManageOffer(candidateUser1, sampleOfferGoogle, 'upload_offer')).toBe(true);
      expect(canManageOffer(candidateUser1, sampleOfferGoogle, 'configure_consent')).toBe(true);
    });

    it('prevents candidate from viewing or managing another candidate offer', () => {
      expect(canViewOffer(candidateUser2, sampleOfferGoogle)).toBe(false);
      expect(canManageOffer(candidateUser2, sampleOfferGoogle, 'upload_offer')).toBe(false);
      expect(canManageOffer(candidateUser2, sampleOfferGoogle, 'configure_consent')).toBe(false);
    });
  });

  describe('Corporate HR Boundary Enforcement', () => {
    it('allows HR verifier to view, sign, and flag offers matching their company', () => {
      expect(canViewOffer(hrGoogleUser, sampleOfferGoogle)).toBe(true);
      expect(canManageOffer(hrGoogleUser, sampleOfferGoogle, 'approve_sign')).toBe(true);
      expect(canManageOffer(hrGoogleUser, sampleOfferGoogle, 'audit_discrepancies')).toBe(true);
    });

    it('strictly prevents HR verifier from viewing, signing, or flagging offers of another company', () => {
      // Amazon HR cannot view or manage Google offer
      expect(canViewOffer(hrAmazonUser, sampleOfferGoogle)).toBe(false);
      expect(canManageOffer(hrAmazonUser, sampleOfferGoogle, 'approve_sign')).toBe(false);
      expect(canManageOffer(hrAmazonUser, sampleOfferGoogle, 'audit_discrepancies')).toBe(false);
    });
  });
});

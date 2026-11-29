import { describe, it, expect } from 'vitest';
import { can, PERMISSIONS } from '../src/core/rbac';

describe('Role-Based Access Control (RBAC)', () => {
  it('allows candidate to upload, verify, and configure consent, but disallows HR approvals', () => {
    expect(can('candidate', 'upload_offer')).toBe(true);
    expect(can('candidate', 'verify_offer')).toBe(true);
    expect(can('candidate', 'configure_consent')).toBe(true);
    expect(can('candidate', 'report_fraud')).toBe(true);

    expect(can('candidate', 'approve_sign')).toBe(false);
    expect(can('candidate', 'audit_discrepancies')).toBe(false);
    expect(can('candidate', 'confirm_fraud')).toBe(false);
  });

  it('allows HR verifier to approve, audit discrepancies, and confirm fraud, but disallows candidate uploads', () => {
    expect(can('hr', 'verify_offer')).toBe(true);
    expect(can('hr', 'approve_sign')).toBe(true);
    expect(can('hr', 'audit_discrepancies')).toBe(true);
    expect(can('hr', 'confirm_fraud')).toBe(true);
    expect(can('hr', 'report_fraud')).toBe(true);

    expect(can('hr', 'upload_offer')).toBe(false);
    expect(can('hr', 'configure_consent')).toBe(false);
  });

  it('allows auditor read-only access to benchmarks and blacklist, and allows reporting with evidence', () => {
    expect(can('auditor', 'view_benchmarks')).toBe(true);
    expect(can('auditor', 'view_blacklist')).toBe(true);
    expect(can('auditor', 'report_fraud')).toBe(true);

    expect(can('auditor', 'upload_offer')).toBe(false);
    expect(can('auditor', 'configure_consent')).toBe(false);
    expect(can('auditor', 'approve_sign')).toBe(false);
    expect(can('auditor', 'audit_discrepancies')).toBe(false);
    expect(can('auditor', 'confirm_fraud')).toBe(false);
  });

  it('maintains strict role separation in PERMISSIONS definition', () => {
    expect(PERMISSIONS.candidate).toContain('upload_offer');
    expect(PERMISSIONS.hr).toContain('approve_sign');
    expect(PERMISSIONS.auditor).toHaveLength(3);
  });
});

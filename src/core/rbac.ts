/**
 * @file src/core/rbac.ts
 * Role-Based Access Control (RBAC) security model for OfferTrust.
 * Restricts privileged operations (approvals, signing, fraud confirmations).
 */

import type { Action, Role } from '../types';

export const PERMISSIONS: Record<Role, readonly Action[]> = {
  candidate: [
    'upload_offer',
    'verify_offer',
    'configure_consent',
    'report_fraud',
    'view_benchmarks',
    'view_blacklist',
  ],
  hr: [
    'verify_offer',
    'approve_sign',
    'audit_discrepancies',
    'confirm_fraud',
    'report_fraud',
    'view_benchmarks',
    'view_blacklist',
  ],
  auditor: [
    'view_benchmarks',
    'view_blacklist',
    'report_fraud',
  ],
};

/**
 * Checks whether a role has authorization to execute a specified action.
 *
 * @param role - Current active role.
 * @param action - Action to be authorized.
 * @returns True if granted, false otherwise.
 */
export function can(role: Role, action: Action): boolean {
  if (!role || !action) {
    return false;
  }
  const allowedActions = PERMISSIONS[role];
  return allowedActions ? allowedActions.includes(action) : false;
}

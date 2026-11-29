/**
 * @file src/core/rbac.ts
 * Role-Based Access Control (RBAC) and contextual authorization security model for HireProof.
 * Enforces strict ownership checks for candidates and company domain-binding checks for HR.
 */

import type { Action, Role, OfferItem } from '../types';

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
 * Checks whether a role has base permission to execute a specified action.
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

export interface AuthContextUser {
  id: string;
  accountType: 'candidate' | 'hr';
  company?: string;
}

/**
 * Checks whether a candidate or HR user is authorized to view a specific offer.
 * - Candidates can only view offers they created / own.
 * - HR verifiers can only view offers submitted for their bound company.
 * - Unauthenticated visitors or auditors cannot inspect private candidate offers.
 *
 * @param user - Signed-in user session, or null if visitor.
 * @param offer - Offer item being requested.
 * @returns True if view access is granted.
 */
export function canViewOffer(user: AuthContextUser | null, offer: OfferItem): boolean {
  if (!user) {
    return false;
  }

  if (user.accountType === 'candidate') {
    return !offer.ownerId || offer.ownerId === user.id;
  }

  if (user.accountType === 'hr') {
    if (!user.company || !offer.metadata.company) {
      return false;
    }
    return user.company.trim().toLowerCase() === offer.metadata.company.trim().toLowerCase();
  }

  return false;
}

/**
 * Checks whether an actor is authorized to modify, sign, or flag an offer.
 * Enforces both RBAC matrix permissions and resource-level company/ownership boundaries.
 *
 * @param user - Signed-in user session, or null.
 * @param offer - Offer item to be mutated.
 * @param action - Target action.
 * @returns True if granted.
 */
export function canManageOffer(
  user: AuthContextUser | null,
  offer: OfferItem,
  action: Action
): boolean {
  if (!user) {
    return false;
  }

  if (!can(user.accountType, action)) {
    return false;
  }

  if (user.accountType === 'candidate') {
    return !offer.ownerId || offer.ownerId === user.id;
  }

  if (user.accountType === 'hr') {
    if (!user.company || !offer.metadata.company) {
      return false;
    }
    return user.company.trim().toLowerCase() === offer.metadata.company.trim().toLowerCase();
  }

  return false;
}

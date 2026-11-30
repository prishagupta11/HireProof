/**
 * @file src/store/useStore.ts
 * Central state store for HireProof.
 * Coordinates offers, verified corporate domain registries, cryptographic keypairs,
 * fraud blacklist entries, expiring shared links, and contextual RBAC boundaries.
 */

import { useState, useEffect, useCallback } from 'react';
import type {
  Action,
  AppStoreState,
  BlacklistEntry,
  CompanyRegistryEntry,
  ConsentSettings,
  ExpiringLink,
  FraudReport,
  OfferItem,
  Role,
} from '../types';
import {
  createInitialCompanyRegistry,
  addOfficialRecruiterEmail,
  removeOfficialRecruiterEmail,
  publishOfficialDomain,
  markReferenceIssuance,
  type RegistryActor,
} from '../core/companyRegistry';
import { can, canManageOffer, type AuthContextUser } from '../core/rbac';
import { generateOfferReference } from '../core/reference';
import {
  submitFraudReport,
  confirmFraudByHr,
  addPublicReply,
  disputeBlacklistListing,
} from '../core/blacklist';
import {
  generateSigningKeyPair,
  exportPublicKeyJwk,
  signOfferHash,
} from '../core/signing';
import {
  createExpiringLink as coreCreateExpiringLink,
  revokeExpiringLink as coreRevokeExpiringLink,
} from '../core/consent';
import {
  INITIAL_OFFERS,
  SEED_BLACKLIST_ENTRIES,
  SEED_FRAUD_REPORTS,
  OFFICIAL_DOMAINS,
} from '../data/seed';

const STORAGE_KEYS = {
  ROLE: 'hireproof_role',
  OFFERS: 'hireproof_offers',
  BLACKLIST: 'hireproof_blacklist',
  REPORTS: 'hireproof_reports',
  LINKS: 'hireproof_links',
  REGISTRY: 'hireproof_company_registry',
};

export type { AppStoreState };

// Memory fallback if localStorage is blocked or unavailable
const memoryFallback: Record<string, string> = {};

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Storage access blocked or restricted
  }
  return memoryFallback[key] || null;
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Storage quota exceeded or disabled
  }
  memoryFallback[key] = value;
}

function loadInitialState(): AppStoreState {
  let savedRole: Role = 'candidate';
  let savedOffers: OfferItem[] = INITIAL_OFFERS;
  let savedBlacklist: BlacklistEntry[] = SEED_BLACKLIST_ENTRIES;
  let savedReports: FraudReport[] = SEED_FRAUD_REPORTS;
  let savedLinks: ExpiringLink[] = [];
  let savedRegistry: CompanyRegistryEntry[] = createInitialCompanyRegistry();

  try {
    const rawRole = safeStorageGet(STORAGE_KEYS.ROLE);
    if (rawRole === 'candidate' || rawRole === 'hr' || rawRole === 'auditor') {
      savedRole = rawRole;
    }

    const rawOffers = safeStorageGet(STORAGE_KEYS.OFFERS);
    if (rawOffers) {
      const parsed = JSON.parse(rawOffers);
      if (Array.isArray(parsed) && parsed.length > 0) {
        let hadRawText = false;
        // Migrate existing records by deleting any persisted rawText and ensuring references
        savedOffers = parsed.map((o) => {
          if (o && typeof o === 'object' && 'rawText' in o) {
            hadRawText = true;
            const { rawText: _removed, ...rest } = o as OfferItem & { rawText?: string };
            return {
              ...rest,
              reference: rest.reference || generateOfferReference(),
            };
          }
          return {
            ...o,
            reference: o.reference || generateOfferReference(),
          };
        });
        if (hadRawText) {
          safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(savedOffers));
        }
      }
    }

    const rawBlacklist = safeStorageGet(STORAGE_KEYS.BLACKLIST);
    if (rawBlacklist) {
      const parsed = JSON.parse(rawBlacklist);
      if (Array.isArray(parsed) && parsed.length > 0) {
        savedBlacklist = parsed;
      }
    }

    const rawReports = safeStorageGet(STORAGE_KEYS.REPORTS);
    if (rawReports) {
      const parsed = JSON.parse(rawReports);
      if (Array.isArray(parsed) && parsed.length > 0) {
        savedReports = parsed;
      }
    }

    const rawLinks = safeStorageGet(STORAGE_KEYS.LINKS);
    if (rawLinks) {
      const parsed = JSON.parse(rawLinks);
      if (Array.isArray(parsed)) {
        savedLinks = parsed;
      }
    }
    const rawRegistry = safeStorageGet(STORAGE_KEYS.REGISTRY);
    if (rawRegistry) {
      const parsed = JSON.parse(rawRegistry);
      if (Array.isArray(parsed) && parsed.length > 0) {
        savedRegistry = parsed;
      }
    }
  } catch {
    // Default to clean seed data on parse error
  }

  return {
    currentRole: savedRole,
    offers: savedOffers,
    blacklistEntries: savedBlacklist,
    fraudReports: savedReports,
    expiringLinks: savedLinks,
    officialDomains: OFFICIAL_DOMAINS,
    companyRegistry: savedRegistry,
    hrKeyPair: null,
    hrPublicKeyJwk: null,
  };
}

// Global store singleton
let currentState: AppStoreState = loadInitialState();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

// Initialize HR Keypair in background
if (typeof crypto !== 'undefined' && crypto.subtle) {
  generateSigningKeyPair()
    .then(async (keyPair) => {
      const jwk = await exportPublicKeyJwk(keyPair.publicKey);
      currentState = {
        ...currentState,
        hrKeyPair: keyPair,
        hrPublicKeyJwk: jwk,
      };
      notifyListeners();
    })
    .catch(() => {
      // Ignored in non-crypto environments
    });
}

/**
 * Custom React hook providing access to the HireProof reactive store and actions.
 */
export function useStore() {
  const [state, setState] = useState<AppStoreState>(currentState);

  useEffect(() => {
    const handleChange = () => setState(currentState);
    listeners.add(handleChange);
    return () => {
      listeners.delete(handleChange);
    };
  }, []);

  const setRole = useCallback((newRole: Role) => {
    currentState = { ...currentState, currentRole: newRole };
    safeStorageSet(STORAGE_KEYS.ROLE, newRole);
    notifyListeners();
  }, []);

  const addOffer = useCallback((offer: OfferItem, user?: AuthContextUser | null) => {
    const effectiveRole = user ? user.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'upload_offer')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot upload offers.`);
    }

    const { rawText: _dropped, ...cleanOffer } = offer as OfferItem & { rawText?: string };
    const offerToSave: OfferItem = {
      ...cleanOffer,
      reference: cleanOffer.reference || generateOfferReference(),
      ownerId: user ? user.id : cleanOffer.ownerId,
    };

    const updated = [offerToSave, ...currentState.offers];
    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const upsertOffer = useCallback((offer: OfferItem, user?: AuthContextUser | null) => {
    const effectiveRole = user ? user.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'upload_offer')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot upload offers.`);
    }

    const { rawText: _dropped, ...cleanOffer } = offer as OfferItem & { rawText?: string };
    const offerToSave: OfferItem = {
      ...cleanOffer,
      reference: cleanOffer.reference || generateOfferReference(),
      ownerId: user ? user.id : cleanOffer.ownerId,
    };

    if (user && !canManageOffer(user, offerToSave, 'upload_offer')) {
      throw new Error('Unauthorized: You can only edit your own offers.');
    }

    const exists = currentState.offers.some((o: OfferItem) => o.id === offerToSave.id);
    const updated = exists
      ? currentState.offers.map((o: OfferItem) => (o.id === offerToSave.id ? offerToSave : o))
      : [offerToSave, ...currentState.offers];

    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const deleteOffer = useCallback((offerId: string, user?: AuthContextUser | null) => {
    const target = currentState.offers.find((o: OfferItem) => o.id === offerId);
    if (!target) return;

    if (user && !canManageOffer(user, target, 'upload_offer')) {
      throw new Error('Unauthorized: You can only delete your own offers.');
    }

    const updated = currentState.offers.filter((o: OfferItem) => o.id !== offerId);
    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const updateConsent = useCallback((offerId: string, consent: ConsentSettings, user?: AuthContextUser | null) => {
    const effectiveRole = user ? user.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'configure_consent')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot configure consent.`);
    }

    const target = currentState.offers.find((o: OfferItem) => o.id === offerId);
    if (target && user && !canManageOffer(user, target, 'configure_consent')) {
      throw new Error('Unauthorized: You can only configure consent for your own offers.');
    }

    const updated = currentState.offers.map((o: OfferItem) => (o.id === offerId ? { ...o, consent } : o));
    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const createLink = useCallback(async (
    offerId: string,
    ttlHours: number,
    user?: AuthContextUser | null
  ): Promise<ExpiringLink> => {
    const effectiveRole = user ? user.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'configure_consent')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot generate expiring links.`);
    }

    const target = currentState.offers.find((o: OfferItem) => o.id === offerId);
    if (target && user && !canManageOffer(user, target, 'configure_consent')) {
      throw new Error('Unauthorized: You can only share your own offers.');
    }

    const link = await coreCreateExpiringLink(offerId, ttlHours);
    const updatedLinks = [link, ...currentState.expiringLinks];
    currentState = { ...currentState, expiringLinks: updatedLinks };
    safeStorageSet(STORAGE_KEYS.LINKS, JSON.stringify(updatedLinks));
    notifyListeners();
    return link;
  }, []);

  const revokeLink = useCallback((linkId: string, user?: AuthContextUser | null) => {
    const link = currentState.expiringLinks.find((l) => l.id === linkId);
    if (!link) return;

    const target = currentState.offers.find((o: OfferItem) => o.id === link.offerId);
    if (target && user && !canManageOffer(user, target, 'configure_consent')) {
      throw new Error('Unauthorized: You can only revoke links for your own offers.');
    }

    const updatedLinks = coreRevokeExpiringLink(linkId, currentState.expiringLinks);
    currentState = { ...currentState, expiringLinks: updatedLinks };
    safeStorageSet(STORAGE_KEYS.LINKS, JSON.stringify(updatedLinks));
    notifyListeners();
  }, []);

  const approveAndSignOffer = useCallback(async (
    offerId: string,
    hrIdentity: string | { id?: string; fullName: string; company?: string; isSample?: boolean }
  ) => {
    const hrObj = typeof hrIdentity === 'string'
      ? { fullName: hrIdentity, id: undefined, company: undefined, isSample: false }
      : hrIdentity;

    const authUser: AuthContextUser | null = hrObj.company
      ? { id: hrObj.id || 'hr-user', accountType: 'hr', company: hrObj.company }
      : null;

    const effectiveRole = authUser ? authUser.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'approve_sign')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot approve or digitally sign offers.`);
    }

    const targetOffer = currentState.offers.find((o: OfferItem) => o.id === offerId);
    if (!targetOffer) {
      throw new Error('Offer not found.');
    }

    if (authUser && !canManageOffer(authUser, targetOffer, 'approve_sign')) {
      throw new Error(`Unauthorized: You can only approve offers issued by ${authUser.company}.`);
    }

    // Ensure keypair exists
    let keyPair = currentState.hrKeyPair;
    let jwk = currentState.hrPublicKeyJwk;
    if (!keyPair || !jwk) {
      keyPair = await generateSigningKeyPair();
      jwk = await exportPublicKeyJwk(keyPair.publicKey);
      currentState = { ...currentState, hrKeyPair: keyPair, hrPublicKeyJwk: jwk };
    }

    const signature = await signOfferHash(keyPair.privateKey, targetOffer.offerHash);

    const updatedOffers = currentState.offers.map((o: OfferItem) => {
      if (o.id === offerId) {
        return {
          ...o,
          hrApproval: {
            approvedBy: hrObj.fullName || 'Authorized HR Verifier',
            approvedById: hrObj.id,
            approvedByCompany: hrObj.company,
            approvedAt: new Date().toISOString(),
            signature,
            publicKeyJwk: jwk!,
            isSampleSignature: Boolean(hrObj.isSample),
          },
        };
      }
      return o;
    });

    currentState = { ...currentState, offers: updatedOffers };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updatedOffers));
    notifyListeners();
  }, []);

  const flagDiscrepancy = useCallback((
    offerId: string,
    reason: string,
    hrIdentity: string | { id?: string; fullName: string; company?: string }
  ) => {
    const hrObj = typeof hrIdentity === 'string'
      ? { fullName: hrIdentity, id: undefined, company: undefined }
      : hrIdentity;

    const authUser: AuthContextUser | null = hrObj.company
      ? { id: hrObj.id || 'hr-user', accountType: 'hr', company: hrObj.company }
      : null;

    const effectiveRole = authUser ? authUser.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'audit_discrepancies')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot flag discrepancies.`);
    }

    const targetOffer = currentState.offers.find((o: OfferItem) => o.id === offerId);
    if (!targetOffer) {
      throw new Error('Offer not found.');
    }

    if (authUser && !canManageOffer(authUser, targetOffer, 'audit_discrepancies')) {
      throw new Error(`Unauthorized: You can only flag discrepancies for offers issued by ${authUser.company}.`);
    }

    const updatedOffers = currentState.offers.map((o: OfferItem) => {
      if (o.id === offerId) {
        const discrepancies = o.discrepancies ? [...o.discrepancies] : [];
        discrepancies.push({
          flaggedBy: hrObj.fullName || 'HR Compliance Auditor',
          flaggedById: hrObj.id,
          flaggedAt: new Date().toISOString(),
          reason,
        });
        return { ...o, discrepancies };
      }
      return o;
    });

    currentState = { ...currentState, offers: updatedOffers };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updatedOffers));
    notifyListeners();
  }, []);

  const submitReport = useCallback(
    (reportData: {
      target: string;
      targetType: 'email' | 'company';
      category?: string;
      reason: string;
      incidentDate?: string;
      evidenceHash: string;
      reporterId: string;
      reporterAccountCreatedAt?: string;
    }) => {
      if (!reportData.reporterId) {
        throw new Error('A signed-in account is required to submit a fraud report.');
      }

      const res = submitFraudReport(
        { ...reportData, reporterRole: currentState.currentRole },
        { entries: currentState.blacklistEntries, reports: currentState.fraudReports }
      );

      if (!res.success) {
        throw new Error(res.error || 'Failed to submit fraud report.');
      }

      currentState = {
        ...currentState,
        blacklistEntries: res.updatedState.entries,
        fraudReports: res.updatedState.reports,
      };

      safeStorageSet(STORAGE_KEYS.BLACKLIST, JSON.stringify(res.updatedState.entries));
      safeStorageSet(STORAGE_KEYS.REPORTS, JSON.stringify(res.updatedState.reports));
      notifyListeners();
    },
    []
  );

  const postPublicReply = useCallback(
    (target: string, reply: { author: string; role: string; message: string }) => {
      const updated = addPublicReply(target, reply, {
        entries: currentState.blacklistEntries,
        reports: currentState.fraudReports,
      });
      currentState = {
        ...currentState,
        blacklistEntries: updated.entries,
        fraudReports: updated.reports,
      };
      safeStorageSet(STORAGE_KEYS.BLACKLIST, JSON.stringify(updated.entries));
      notifyListeners();
    },
    []
  );

  const disputeListing = useCallback(
    (target: string, actor: string, reason: string) => {
      const updated = disputeBlacklistListing(target, actor, reason, {
        entries: currentState.blacklistEntries,
        reports: currentState.fraudReports,
      });
      currentState = {
        ...currentState,
        blacklistEntries: updated.entries,
        fraudReports: updated.reports,
      };
      safeStorageSet(STORAGE_KEYS.BLACKLIST, JSON.stringify(updated.entries));
      safeStorageSet(STORAGE_KEYS.REPORTS, JSON.stringify(updated.reports));
      notifyListeners();
    },
    []
  );

  const confirmFraud = useCallback((target: string, user?: AuthContextUser | null) => {
    const effectiveRole = user ? user.accountType : currentState.currentRole;
    if (!can(effectiveRole, 'confirm_fraud')) {
      throw new Error(`Unauthorized: Role "${effectiveRole}" cannot confirm fraud.`);
    }

    const updatedState = confirmFraudByHr(target, {
      entries: currentState.blacklistEntries,
      reports: currentState.fraudReports,
    });

    currentState = {
      ...currentState,
      blacklistEntries: updatedState.entries,
      fraudReports: updatedState.reports,
    };

    safeStorageSet(STORAGE_KEYS.BLACKLIST, JSON.stringify(updatedState.entries));
    safeStorageSet(STORAGE_KEYS.REPORTS, JSON.stringify(updatedState.reports));
    notifyListeners();
  }, []);

  const addCompanyRecruiter = useCallback(
    (company: string, email: string, actor: RegistryActor | null | undefined) => {
      const res = addOfficialRecruiterEmail(currentState.companyRegistry, company, email, actor);
      if (!res.success) {
        throw new Error(res.error || 'Unable to add recruiter email.');
      }
      currentState = { ...currentState, companyRegistry: res.registry };
      safeStorageSet(STORAGE_KEYS.REGISTRY, JSON.stringify(res.registry));
      notifyListeners();
    },
    []
  );

  const removeCompanyRecruiter = useCallback(
    (company: string, email: string, actor: RegistryActor | null | undefined) => {
      const res = removeOfficialRecruiterEmail(currentState.companyRegistry, company, email, actor);
      if (!res.success) {
        throw new Error(res.error || 'Unable to remove recruiter email.');
      }
      currentState = { ...currentState, companyRegistry: res.registry };
      safeStorageSet(STORAGE_KEYS.REGISTRY, JSON.stringify(res.registry));
      notifyListeners();
    },
    []
  );

  const publishCompanyDomain = useCallback(
    (company: string, domain: string, actor: RegistryActor | null | undefined) => {
      const res = publishOfficialDomain(currentState.companyRegistry, company, domain, actor);
      if (!res.success) {
        throw new Error(res.error || 'Unable to publish domain.');
      }
      currentState = { ...currentState, companyRegistry: res.registry };
      safeStorageSet(STORAGE_KEYS.REGISTRY, JSON.stringify(res.registry));
      notifyListeners();
    },
    []
  );

  const markCompanyIssuance = useCallback(
    (
      company: string,
      referenceOrHash: string,
      status: 'issued' | 'denied',
      reason: string,
      actor: RegistryActor | null | undefined
    ) => {
      const res = markReferenceIssuance(
        currentState.companyRegistry,
        company,
        referenceOrHash,
        status,
        reason,
        actor
      );
      if (!res.success) {
        throw new Error(res.error || 'Unable to update issuance decision.');
      }
      currentState = { ...currentState, companyRegistry: res.registry };
      safeStorageSet(STORAGE_KEYS.REGISTRY, JSON.stringify(res.registry));
      notifyListeners();
    },
    []
  );

  const resetToSeedData = useCallback(() => {
    const freshRegistry = createInitialCompanyRegistry();
    currentState = {
      currentRole: 'candidate',
      offers: INITIAL_OFFERS,
      blacklistEntries: SEED_BLACKLIST_ENTRIES,
      fraudReports: SEED_FRAUD_REPORTS,
      expiringLinks: [],
      officialDomains: OFFICIAL_DOMAINS,
      companyRegistry: freshRegistry,
      hrKeyPair: currentState.hrKeyPair,
      hrPublicKeyJwk: currentState.hrPublicKeyJwk,
    };

    safeStorageSet(STORAGE_KEYS.ROLE, 'candidate');
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(INITIAL_OFFERS));
    safeStorageSet(STORAGE_KEYS.BLACKLIST, JSON.stringify(SEED_BLACKLIST_ENTRIES));
    safeStorageSet(STORAGE_KEYS.REPORTS, JSON.stringify(SEED_FRAUD_REPORTS));
    safeStorageSet(STORAGE_KEYS.LINKS, JSON.stringify([]));
    safeStorageSet(STORAGE_KEYS.REGISTRY, JSON.stringify(freshRegistry));
    notifyListeners();
  }, []);

  const checkPermission = useCallback(
    (action: Action) => can(currentState.currentRole, action),
    []
  );

  return {
    state,
    setRole,
    addOffer,
    upsertOffer,
    deleteOffer,
    updateConsent,
    createLink,
    revokeLink,
    approveAndSignOffer,
    flagDiscrepancy,
    submitReport,
    postPublicReply,
    disputeListing,
    confirmFraud,
    addCompanyRecruiter,
    removeCompanyRecruiter,
    publishCompanyDomain,
    markCompanyIssuance,
    resetToSeedData,
    checkPermission,
  };
}

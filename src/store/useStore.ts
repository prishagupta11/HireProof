/**
 * @file src/store/useStore.ts
 * Central state store with localStorage persistence, safe try/catch error boundaries,
 * RBAC authorization enforcement, and reactive subscription hooks.
 */

import { useState, useEffect, useCallback } from 'react';
import type {
  Action,
  BlacklistEntry,
  ConsentSettings,
  ExpiringLink,
  FraudReport,
  OfferItem,
  Role,
} from '../types';
import { can } from '../core/rbac';
import { generateSigningKeyPair, signOfferHash, exportPublicKeyJwk } from '../core/signing';
import { submitFraudReport, confirmFraudByHr } from '../core/blacklist';
import { createExpiringLink as coreCreateExpiringLink } from '../core/consent';
import {
  INITIAL_OFFERS,
  SEED_BLACKLIST_ENTRIES,
  SEED_FRAUD_REPORTS,
  OFFICIAL_DOMAINS,
} from '../data/seed';

const STORAGE_KEYS = {
  ROLE: 'offertrust_role',
  OFFERS: 'offertrust_offers',
  BLACKLIST: 'offertrust_blacklist',
  REPORTS: 'offertrust_reports',
  LINKS: 'offertrust_links',
};

export interface AppStoreState {
  currentRole: Role;
  offers: OfferItem[];
  blacklistEntries: BlacklistEntry[];
  fraudReports: FraudReport[];
  expiringLinks: ExpiringLink[];
  officialDomains: Record<string, string[]>;
  hrKeyPair: CryptoKeyPair | null;
  hrPublicKeyJwk: JsonWebKey | null;
}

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

  try {
    const rawRole = safeStorageGet(STORAGE_KEYS.ROLE);
    if (rawRole === 'candidate' || rawRole === 'hr' || rawRole === 'auditor') {
      savedRole = rawRole;
    }

    const rawOffers = safeStorageGet(STORAGE_KEYS.OFFERS);
    if (rawOffers) {
      const parsed = JSON.parse(rawOffers);
      if (Array.isArray(parsed) && parsed.length > 0) {
        savedOffers = parsed;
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
 * Custom React hook providing access to the OfferTrust reactive store and actions.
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

  const addOffer = useCallback((offer: OfferItem) => {
    if (!can(currentState.currentRole, 'upload_offer')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot upload offers.`);
    }

    const updated = [offer, ...currentState.offers];
    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const upsertOffer = useCallback((offer: OfferItem) => {
    if (!can(currentState.currentRole, 'upload_offer')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot upload offers.`);
    }

    const exists = currentState.offers.some((o) => o.id === offer.id);
    const updated = exists
      ? currentState.offers.map((o) => (o.id === offer.id ? offer : o))
      : [offer, ...currentState.offers];

    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const updateConsent = useCallback((offerId: string, consent: ConsentSettings) => {
    if (!can(currentState.currentRole, 'configure_consent')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot configure consent.`);
    }

    const updated = currentState.offers.map((o) => (o.id === offerId ? { ...o, consent } : o));
    currentState = { ...currentState, offers: updated };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updated));
    notifyListeners();
  }, []);

  const createLink = useCallback(async (offerId: string, ttlHours: number): Promise<ExpiringLink> => {
    if (!can(currentState.currentRole, 'configure_consent')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot generate expiring links.`);
    }

    const link = await coreCreateExpiringLink(offerId, ttlHours);
    const updatedLinks = [link, ...currentState.expiringLinks];
    currentState = { ...currentState, expiringLinks: updatedLinks };
    safeStorageSet(STORAGE_KEYS.LINKS, JSON.stringify(updatedLinks));
    notifyListeners();
    return link;
  }, []);

  const approveAndSignOffer = useCallback(async (offerId: string, hrName: string) => {
    if (!can(currentState.currentRole, 'approve_sign')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot approve or digitally sign offers.`);
    }

    const targetOffer = currentState.offers.find((o) => o.id === offerId);
    if (!targetOffer) {
      throw new Error('Offer not found.');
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

    const updatedOffers = currentState.offers.map((o) => {
      if (o.id === offerId) {
        return {
          ...o,
          hrApproval: {
            approvedBy: hrName || 'Authorized HR Verifier',
            approvedAt: new Date().toISOString(),
            signature,
            publicKeyJwk: jwk!,
          },
        };
      }
      return o;
    });

    currentState = { ...currentState, offers: updatedOffers };
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(updatedOffers));
    notifyListeners();
  }, []);

  const flagDiscrepancy = useCallback((offerId: string, reason: string, hrName: string) => {
    if (!can(currentState.currentRole, 'audit_discrepancies')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot flag discrepancies.`);
    }

    const updatedOffers = currentState.offers.map((o) => {
      if (o.id === offerId) {
        const discrepancies = o.discrepancies ? [...o.discrepancies] : [];
        discrepancies.push({
          flaggedBy: hrName || 'HR Compliance Auditor',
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
      reason: string;
      evidenceHash: string;
    }) => {
      if (!can(currentState.currentRole, 'report_fraud')) {
        throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot report fraud.`);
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

  const confirmFraud = useCallback((target: string) => {
    if (!can(currentState.currentRole, 'confirm_fraud')) {
      throw new Error(`Unauthorized: Role "${currentState.currentRole}" cannot confirm fraud.`);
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

  const resetToSeedData = useCallback(() => {
    currentState = {
      currentRole: 'candidate',
      offers: INITIAL_OFFERS,
      blacklistEntries: SEED_BLACKLIST_ENTRIES,
      fraudReports: SEED_FRAUD_REPORTS,
      expiringLinks: [],
      officialDomains: OFFICIAL_DOMAINS,
      hrKeyPair: currentState.hrKeyPair,
      hrPublicKeyJwk: currentState.hrPublicKeyJwk,
    };

    safeStorageSet(STORAGE_KEYS.ROLE, 'candidate');
    safeStorageSet(STORAGE_KEYS.OFFERS, JSON.stringify(INITIAL_OFFERS));
    safeStorageSet(STORAGE_KEYS.BLACKLIST, JSON.stringify(SEED_BLACKLIST_ENTRIES));
    safeStorageSet(STORAGE_KEYS.REPORTS, JSON.stringify(SEED_FRAUD_REPORTS));
    safeStorageSet(STORAGE_KEYS.LINKS, JSON.stringify([]));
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
    updateConsent,
    createLink,
    approveAndSignOffer,
    flagDiscrepancy,
    submitReport,
    confirmFraud,
    resetToSeedData,
    checkPermission,
  };
}

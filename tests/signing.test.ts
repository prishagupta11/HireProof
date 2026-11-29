import { describe, it, expect } from 'vitest';
import {
  generateSigningKeyPair,
  signOfferHash,
  verifySignature,
  exportPublicKeyJwk,
  verifyOfferIntegrity,
} from '../src/core/signing';
import type { OfferItem } from '../src/types';
import { INITIAL_OFFERS, DEMO_RAW_TEXTS } from '../src/data/seed';

describe('Web Crypto ECDSA Digital Signatures & Tamper Auditing', () => {
  it('generates non-extractable ECDSA P-256 keypair and performs sign/verify roundtrip', async () => {
    const keyPair = await generateSigningKeyPair();
    expect(keyPair.privateKey).toBeDefined();
    expect(keyPair.publicKey).toBeDefined();
    expect(keyPair.privateKey.extractable).toBe(false);

    const offerHash = 'd47f0ad821b6c99b5f888765d4ed6d47c1633fb11f23a932af92c0c834c03865';
    const signature = await signOfferHash(keyPair.privateKey, offerHash);

    expect(typeof signature).toBe('string');
    expect(signature.length).toBeGreaterThan(64);

    // Verify using CryptoKey
    const isValidKey = await verifySignature(keyPair.publicKey, signature, offerHash);
    expect(isValidKey).toBe(true);

    // Verify using exported JWK
    const jwk = await exportPublicKeyJwk(keyPair.publicKey);
    const isValidJwk = await verifySignature(jwk, signature, offerHash);
    expect(isValidJwk).toBe(true);
  });

  it('fails signature verification if offer hash has been altered', async () => {
    const keyPair = await generateSigningKeyPair();
    const originalHash = 'd47f0ad821b6c99b5f888765d4ed6d47c1633fb11f23a932af92c0c834c03865';
    const tamperedHash = 'e47f0ad821b6c99b5f888765d4ed6d47c1633fb11f23a932af92c0c834c03869';

    const signature = await signOfferHash(keyPair.privateKey, originalHash);
    const isValid = await verifySignature(keyPair.publicKey, signature, tamperedHash);

    expect(isValid).toBe(false);
  });

  it('detects tampering when stored offer hash does not match computed hash of text', async () => {
    const offer: OfferItem = {
      ...INITIAL_OFFERS[0],
    };

    const integrity = await verifyOfferIntegrity(
      offer,
      DEMO_RAW_TEXTS.genuineGoogle + '\nUnauthorized addition: ₹50,000 joining bonus paid immediately.'
    );
    expect(integrity.isTampered).toBe(true);
    expect(integrity.reason).toContain('Cryptographic hash mismatch');
  });

  it('detects tampering when digital signature fails verification', async () => {
    const keyPair1 = await generateSigningKeyPair();
    const keyPair2 = await generateSigningKeyPair();

    const offerHash = INITIAL_OFFERS[0].offerHash;
    const forgedSignature = await signOfferHash(keyPair1.privateKey, offerHash);
    const jwk2 = await exportPublicKeyJwk(keyPair2.publicKey);

    const offer: OfferItem = {
      ...INITIAL_OFFERS[0],
      hrApproval: {
        approvedBy: 'Attacker',
        approvedAt: new Date().toISOString(),
        signature: forgedSignature,
        publicKeyJwk: jwk2, // Mismatched public key
      },
    };

    const integrity = await verifyOfferIntegrity(offer);
    expect(integrity.isTampered).toBe(true);
    expect(integrity.reason).toContain('signature failed verification');
  });
});

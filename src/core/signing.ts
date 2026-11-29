/**
 * @file src/core/signing.ts
 * Web Crypto ECDSA digital signatures and tamper detection for HR verification.
 * In-memory non-extractable private keys and exported public keys in JWK format.
 */

import type { OfferItem } from '../types';
import { sha256Hex, normalizeOfferText } from './hash';

const ECDSA_KEY_ALGORITHM: EcKeyGenParams = {
  name: 'ECDSA',
  namedCurve: 'P-256',
};

const SIGNING_ALGORITHM: EcdsaParams = {
  name: 'ECDSA',
  hash: { name: 'SHA-256' },
};

/**
 * Generates an in-memory ECDSA P-256 keypair for digital signing.
 * The private key is non-extractable, ensuring zero credential leak vulnerabilities.
 *
 * @returns CryptoKeyPair containing non-extractable private key and extractable public key.
 */
export async function generateSigningKeyPair(): Promise<CryptoKeyPair> {
  return await crypto.subtle.generateKey(
    ECDSA_KEY_ALGORITHM,
    false, // Private key non-extractable
    ['sign', 'verify']
  );
}

/**
 * Signs an offer hash using the verifier's in-memory ECDSA private key.
 *
 * @param privateKey - Non-extractable ECDSA CryptoKey.
 * @param offerHash - 64-char SHA-256 offer hash string.
 * @returns Hex-encoded cryptographic signature.
 */
export async function signOfferHash(privateKey: CryptoKey, offerHash: string): Promise<string> {
  const data = new TextEncoder().encode(offerHash);
  const signatureBuffer = await crypto.subtle.sign(SIGNING_ALGORITHM, privateKey, data);
  const signatureArray = Array.from(new Uint8Array(signatureBuffer));
  return signatureArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Exports a public key to JSON Web Key (JWK) format for verifiable ledger storage.
 *
 * @param publicKey - The public CryptoKey.
 * @returns JsonWebKey representation.
 */
export async function exportPublicKeyJwk(publicKey: CryptoKey): Promise<JsonWebKey> {
  return await crypto.subtle.exportKey('jwk', publicKey);
}

/**
 * Imports an ECDSA P-256 public key from JWK format for signature verification.
 *
 * @param jwk - The JSON Web Key representation.
 * @returns Imported CryptoKey.
 */
export async function importPublicKeyJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'jwk',
    jwk,
    ECDSA_KEY_ALGORITHM,
    true,
    ['verify']
  );
}

/**
 * Verifies that a digital signature is mathematically valid for a given offer hash.
 *
 * @param publicKey - CryptoKey or JsonWebKey.
 * @param signatureHex - Hex-encoded signature.
 * @param offerHash - The signed offer hash string.
 * @returns True if signature is valid.
 */
export async function verifySignature(
  publicKey: CryptoKey | JsonWebKey,
  signatureHex: string,
  offerHash: string
): Promise<boolean> {
  try {
    let key: CryptoKey;
    if ('kty' in (publicKey as Record<string, unknown>)) {
      key = await importPublicKeyJwk(publicKey as JsonWebKey);
    } else {
      key = publicKey as CryptoKey;
    }

    const signatureBytes = new Uint8Array(
      signatureHex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || []
    );

    const data = new TextEncoder().encode(offerHash);
    return await crypto.subtle.verify(SIGNING_ALGORITHM, key, signatureBytes, data);
  } catch {
    return false;
  }
}

/**
 * Audits an offer record to detect tampering or signature repudiation.
 *
 * @param offer - The stored offer item.
 * @returns Tamper audit result.
 */
export async function verifyOfferIntegrity(
  offer: OfferItem,
  rawText?: string
): Promise<{ isTampered: boolean; reason?: string }> {
  // 1. Recompute SHA-256 from normalized raw text if provided
  if (offer.fileType === 'text' && typeof rawText === 'string' && rawText.length > 0) {
    const recomputedHash = await sha256Hex(normalizeOfferText(rawText));
    if (recomputedHash !== offer.offerHash) {
      return {
        isTampered: true,
        reason: `Cryptographic hash mismatch: Document content has been modified after ingestion (Stored: ${offer.offerHash.slice(0, 10)}... vs Recomputed: ${recomputedHash.slice(0, 10)}...).`,
      };
    }
  }

  // 2. If HR approval is present, verify digital signature against public key JWK
  if (offer.hrApproval) {
    const isValid = await verifySignature(
      offer.hrApproval.publicKeyJwk,
      offer.hrApproval.signature,
      offer.offerHash
    );

    if (!isValid) {
      return {
        isTampered: true,
        reason: 'HR digital cryptographic signature failed verification. Approval record may be forged or tampered.',
      };
    }
  }

  return { isTampered: false };
}

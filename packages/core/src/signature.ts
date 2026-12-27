import { ed25519 } from '@noble/curves/ed25519.js';
import { p256 } from '@noble/curves/nist.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { encodeDidKey, resolveDidKey } from './did.ts';
import { AuthorizationError } from './errors.ts';
import type { SignatureAlgorithm } from './varsig.ts';

export interface Signer {
  readonly did: string;
  readonly algorithm: SignatureAlgorithm;
  sign(message: Uint8Array): Uint8Array | Promise<Uint8Array>;
}

/**
 * In-memory signer for tests, vectors and demos. Do not load a production key into it.
 * Signatures are deterministic (RFC 8032, RFC 6979) and canonical (low-S for ECDSA).
 */
export function createLocalSigner(algorithm: SignatureAlgorithm, secretKey: Uint8Array): Signer {
  const key = Uint8Array.from(secretKey);
  if (algorithm === 'Ed25519') {
    return {
      algorithm,
      did: encodeDidKey(algorithm, ed25519.getPublicKey(key)),
      sign: (message) => ed25519.sign(message, key),
    };
  }
  const curve = algorithm === 'ES256' ? p256 : secp256k1;
  return {
    algorithm,
    did: encodeDidKey(algorithm, curve.getPublicKey(key, true)),
    sign: (message) => curve.sign(message, key, { lowS: true }),
  };
}

/** Verifies against the issuer DID and rejects non-canonical signatures (varsig v1.0.1). */
export function verifySignature(
  issuer: string,
  headerAlgorithm: SignatureAlgorithm,
  message: Uint8Array,
  signature: Uint8Array,
): void {
  const { algorithm, publicKey } = resolveDidKey(issuer);
  if (algorithm !== headerAlgorithm) {
    throw new AuthorizationError(
      'INVALID_SIGNATURE',
      'varsig algorithm does not match the issuer key type',
    );
  }
  let valid = false;
  try {
    if (algorithm === 'Ed25519') {
      valid = ed25519.verify(signature, message, publicKey, { zip215: false });
    } else {
      const curve = algorithm === 'ES256' ? p256 : secp256k1;
      valid = curve.verify(signature, message, publicKey, { lowS: true });
    }
  } catch {
    valid = false;
  }
  if (!valid) throw new AuthorizationError('INVALID_SIGNATURE', 'signature is not valid');
}

import { AuthorizationError } from './errors.ts';

/**
 * Varsig v1 headers for the three signature algorithms the UCAN 1.0 cryptosuite requires.
 * Codes: https://github.com/ChainAgnostic/varsig (v1.0.1) and the multicodec table.
 *
 * There is deliberately no EIP-712 or WebAuthn entry: no code point is registered for either.
 */
export type SignatureAlgorithm = 'Ed25519' | 'ES256' | 'ES256K';

const PREFIX = 0x34;
const VERSION = 0x01;
const DAG_CBOR = 0x71;

const SEGMENTS: Record<SignatureAlgorithm, readonly number[]> = {
  Ed25519: [0xed, 0xed, 0x13], // EdDSA, edwards25519, sha2-512
  ES256: [0xec, 0x1200, 0x12], // ECDSA, P-256, sha2-256
  ES256K: [0xec, 0xe7, 0x12], // ECDSA, secp256k1, sha2-256
};

function varint(value: number): number[] {
  const out: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    out.push((rest & 0x7f) | 0x80);
    rest >>>= 7;
  }
  out.push(rest);
  return out;
}

export function encodeVarsig(algorithm: SignatureAlgorithm): Uint8Array {
  return Uint8Array.from([PREFIX, VERSION, ...SEGMENTS[algorithm], DAG_CBOR].flatMap(varint));
}

const HEADERS = (Object.keys(SEGMENTS) as SignatureAlgorithm[]).map((algorithm) => ({
  algorithm,
  bytes: encodeVarsig(algorithm),
}));

/** Exact byte match, so non-minimal varints, trailing bytes and unknown codes are all rejected. */
export function decodeVarsig(header: Uint8Array): SignatureAlgorithm {
  const match = HEADERS.find(
    ({ bytes }) => bytes.length === header.length && bytes.every((b, i) => b === header[i]),
  );
  if (!match) {
    throw new AuthorizationError('UNSUPPORTED', 'varsig header is not a supported v1 header');
  }
  return match.algorithm;
}

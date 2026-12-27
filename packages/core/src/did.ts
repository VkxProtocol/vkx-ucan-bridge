import { base58btc } from 'multiformats/bases/base58';
import { AuthorizationError } from './errors.ts';
import type { SignatureAlgorithm } from './varsig.ts';

const KEY_TYPES: ReadonlyArray<{
  algorithm: SignatureAlgorithm;
  prefix: readonly [number, number];
  length: number;
}> = [
  { algorithm: 'Ed25519', prefix: [0xed, 0x01], length: 32 },
  { algorithm: 'ES256', prefix: [0x80, 0x24], length: 33 },
  { algorithm: 'ES256K', prefix: [0xe7, 0x01], length: 33 },
];

const DID = /^did:[a-z0-9]+:[A-Za-z0-9._:%-]+(?:#[^#\s]+)?$/;

export function isDid(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 2048 && DID.test(value);
}

/** Principal comparison ignores the DID fragment, as the delegation spec requires. */
export function samePrincipal(a: string, b: string): boolean {
  return a.split('#', 1)[0] === b.split('#', 1)[0];
}

export function encodeDidKey(algorithm: SignatureAlgorithm, publicKey: Uint8Array): string {
  const type = KEY_TYPES.find((candidate) => candidate.algorithm === algorithm);
  if (!type || publicKey.length !== type.length) {
    throw new TypeError(`invalid ${algorithm} public key length`);
  }
  return `did:key:${base58btc.encode(Uint8Array.from([...type.prefix, ...publicKey]))}`;
}

/** Only `did:key` can be resolved. Any other method fails closed instead of being trusted. */
export function resolveDidKey(did: string): {
  algorithm: SignatureAlgorithm;
  publicKey: Uint8Array;
} {
  const id = did.split('#', 1)[0] ?? '';
  if (!id.startsWith('did:key:z')) {
    throw new AuthorizationError('UNSUPPORTED', 'only did:key issuers can be verified');
  }
  let bytes: Uint8Array;
  try {
    bytes = base58btc.decode(id.slice('did:key:'.length));
  } catch (cause) {
    throw new AuthorizationError('MALFORMED', 'did:key is not valid base58btc', { cause });
  }
  const type = KEY_TYPES.find(
    ({ prefix, length }) =>
      bytes[0] === prefix[0] && bytes[1] === prefix[1] && bytes.length === length + 2,
  );
  if (!type) throw new AuthorizationError('UNSUPPORTED', 'unsupported did:key key type');
  return { algorithm: type.algorithm, publicKey: bytes.slice(2) };
}

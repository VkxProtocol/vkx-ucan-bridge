import { createHash } from 'node:crypto';
import * as dagCbor from '@ipld/dag-cbor';
import { CID } from 'multiformats/cid';
import * as Digest from 'multiformats/hashes/digest';
import { isDid } from './did.ts';
import { AuthorizationError } from './errors.ts';
import { parsePolicy, type Statement } from './policy.ts';
import { isMap } from './selector.ts';
import { type Signer, verifySignature } from './signature.ts';
import { decodeVarsig, encodeVarsig } from './varsig.ts';

export const DELEGATION_TAG = 'ucan/dlg@1.0.0';
export const INVOCATION_TAG = 'ucan/inv@1.0.0';

/** Bounds the work an unauthenticated caller can cause before any signature is checked. */
export const MAX_TOKEN_BYTES = 64 * 1024;

export interface DelegationPayload {
  iss: string;
  aud: string;
  sub: string | null;
  cmd: string;
  pol: unknown[];
  nonce: Uint8Array;
  exp: number | null;
  nbf?: number;
  meta?: Record<string, unknown>;
}

export interface InvocationPayload {
  iss: string;
  sub: string;
  aud?: string;
  cmd: string;
  args: Record<string, unknown>;
  prf: CID[];
  nonce: Uint8Array;
  exp: number | null;
  iat?: number;
  cause?: CID;
  meta?: Record<string, unknown>;
}

export interface Delegation {
  readonly cid: string;
  readonly payload: DelegationPayload;
  readonly policy: readonly Statement[];
}

export interface Invocation {
  readonly cid: string;
  readonly payload: InvocationPayload;
}

function malformed(message: string, cause?: unknown): never {
  throw new AuthorizationError('MALFORMED', message, { cause });
}

export function computeCid(bytes: Uint8Array): CID {
  const digest = createHash('sha256').update(bytes).digest();
  return CID.createV1(dagCbor.code, Digest.create(0x12, digest));
}

const COMMAND = /^(?:\/|(?:\/[^/\s]+)+)$/u;

export function isCommand(value: unknown): value is string {
  return typeof value === 'string' && COMMAND.test(value) && value === value.toLowerCase();
}

/** `/crypto` covers `/crypto/sign` but not `/cryptocurrency`. */
export function commandCovers(granted: string, requested: string): boolean {
  return granted === '/' || granted === requested || requested.startsWith(`${granted}/`);
}

const timestamp = (value: unknown): value is number => Number.isSafeInteger(value);
const optional = (check: (value: unknown) => boolean) => (value: unknown) =>
  value === undefined || check(value);

const COMMON = {
  iss: isDid,
  cmd: isCommand,
  nonce: (value: unknown) => value instanceof Uint8Array,
  exp: (value: unknown) => value === null || timestamp(value),
  meta: optional(isMap),
};

const DELEGATION_FIELDS: Record<string, (value: unknown) => boolean> = {
  ...COMMON,
  aud: isDid,
  sub: (value) => value === null || isDid(value),
  pol: Array.isArray,
  nbf: optional(timestamp),
};

const INVOCATION_FIELDS: Record<string, (value: unknown) => boolean> = {
  ...COMMON,
  sub: isDid,
  aud: optional(isDid),
  args: isMap,
  prf: (value) => Array.isArray(value) && value.every((link) => CID.asCID(link) !== null),
  iat: optional(timestamp),
  cause: optional((value) => CID.asCID(value) !== null),
};

function assertFields(
  payload: Record<string, unknown>,
  fields: Record<string, (value: unknown) => boolean>,
): void {
  // An unknown field may be a restriction this version does not understand, so it is refused.
  for (const key of Object.keys(payload)) {
    if (!Object.hasOwn(fields, key)) malformed(`unknown payload field ${JSON.stringify(key)}`);
  }
  for (const [key, check] of Object.entries(fields)) {
    if (!check(Object.hasOwn(payload, key) ? payload[key] : undefined)) {
      malformed(`payload field ${key} is missing or invalid`);
    }
  }
}

function assertInvocation(payload: Record<string, unknown>): void {
  assertFields(payload, INVOCATION_FIELDS);
  // Both rules are MUSTs of the invocation spec, section "Invocation Payload".
  if (payload.aud === payload.sub) malformed('aud must be omitted when it equals sub');
  if (isMap(payload.meta) && Object.keys(payload.meta).length === 0) {
    malformed('meta must be omitted when empty');
  }
}

/** Decodes an envelope, enforces canonical DAG-CBOR and verifies the issuer signature. */
function open(bytes: Uint8Array, tag: string): { cid: string; payload: Record<string, unknown> } {
  if (bytes.length > MAX_TOKEN_BYTES) malformed('token is too large');
  let envelope: unknown;
  let canonical: Uint8Array;
  try {
    envelope = dagCbor.decode(bytes);
    canonical = dagCbor.encode(envelope);
  } catch (cause) {
    return malformed('token is not valid DAG-CBOR', cause);
  }
  if (canonical.length !== bytes.length || !canonical.every((byte, i) => byte === bytes[i])) {
    malformed('token is not canonically encoded');
  }
  if (!Array.isArray(envelope) || envelope.length !== 2) malformed('envelope must be a pair');
  const [signature, sigPayload] = envelope as [unknown, unknown];
  if (!(signature instanceof Uint8Array) || !isMap(sigPayload)) malformed('invalid envelope');
  const header = sigPayload.h;
  const payload = Object.hasOwn(sigPayload, tag) ? sigPayload[tag] : undefined;
  if (Object.keys(sigPayload).length !== 2 || !(header instanceof Uint8Array) || !isMap(payload)) {
    malformed(`signature payload must contain exactly "h" and "${tag}"`);
  }
  if (!isDid(payload.iss)) malformed('payload field iss is missing or invalid');
  verifySignature(payload.iss, decodeVarsig(header), dagCbor.encode(sigPayload), signature);
  return { cid: computeCid(bytes).toString(), payload };
}

export function openDelegation(bytes: Uint8Array): Delegation {
  const { cid, payload } = open(bytes, DELEGATION_TAG);
  assertFields(payload, DELEGATION_FIELDS);
  const typed = payload as unknown as DelegationPayload;
  return { cid, payload: typed, policy: parsePolicy(typed.pol) };
}

export function openInvocation(bytes: Uint8Array): Invocation {
  const { cid, payload } = open(bytes, INVOCATION_TAG);
  assertInvocation(payload);
  return { cid, payload: payload as unknown as InvocationPayload };
}

async function seal(signer: Signer, tag: string, payload: object): Promise<Uint8Array> {
  const sigPayload = { h: encodeVarsig(signer.algorithm), [tag]: payload };
  const signature = await signer.sign(dagCbor.encode(sigPayload));
  return dagCbor.encode([signature, sigPayload]);
}

export async function issueDelegation(
  signer: Signer,
  payload: Omit<DelegationPayload, 'iss'>,
): Promise<Uint8Array> {
  const complete = { iss: signer.did, ...payload };
  assertFields(complete, DELEGATION_FIELDS);
  parsePolicy(complete.pol);
  return seal(signer, DELEGATION_TAG, complete);
}

export async function issueInvocation(
  signer: Signer,
  payload: Omit<InvocationPayload, 'iss'>,
): Promise<Uint8Array> {
  const complete = { iss: signer.did, ...payload };
  assertInvocation(complete);
  return seal(signer, INVOCATION_TAG, complete);
}

import { isDid, samePrincipal } from './did.ts';
import { AuthorizationError } from './errors.ts';
import { matchesPolicy } from './policy.ts';
import type { ReplayStore } from './replay.ts';
import {
  commandCovers,
  computeCid,
  type Delegation,
  type Invocation,
  openDelegation,
  openInvocation,
} from './token.ts';

export const MAX_PROOFS = 16;

/**
 * Answers whether a delegation was revoked by one of the issuers in the presented chain.
 * It must throw when it cannot tell. Verifying `/ucan/revoke` tokens is not implemented here.
 */
export interface RevocationChecker {
  isRevoked(delegationCid: string, chainIssuers: readonly string[]): Promise<boolean>;
}

/** Every field is required, so a caller cannot silently skip a check. */
export interface ValidationContext {
  /** DID of the service that is about to act. */
  executor: string;
  /** Current time in Unix seconds. */
  now: number;
  /** Encoded delegations. They are matched by the CID computed from their bytes. */
  proofs: readonly Uint8Array[];
  revocation: RevocationChecker;
  replay: ReplayStore;
}

export interface AuthorizedInvocation {
  readonly invocation: Invocation;
  /** Proof chain, root first. Empty when the subject invoked its own capability. */
  readonly chain: readonly Delegation[];
}

function reject(...args: ConstructorParameters<typeof AuthorizationError>): never {
  throw new AuthorizationError(...args);
}

function assertTime(label: string, payload: { exp: number | null; nbf?: number }, now: number) {
  if (payload.exp !== null && now > payload.exp) reject('EXPIRED', `${label} has expired`);
  if (payload.nbf !== undefined && now < payload.nbf) {
    reject('NOT_YET_VALID', `${label} is not valid yet`);
  }
}

function resolveChain(invocation: Invocation, proofs: readonly Uint8Array[]): Delegation[] {
  const links = invocation.payload.prf;
  if (links.length > MAX_PROOFS || proofs.length > MAX_PROOFS) {
    reject('MALFORMED', 'proof chain is too long');
  }
  const byCid = new Map(proofs.map((bytes) => [computeCid(bytes).toString(), bytes]));
  return links.map((link) => {
    const bytes = byCid.get(link.toString());
    if (!bytes) return reject('UNAVAILABLE_PROOF', `proof ${link} was not provided`);
    return openDelegation(bytes);
  });
}

/**
 * Validates an invocation against UCAN 1.0 and records it as used. Resolves only when every check
 * passed; any doubt throws. The CID is recorded last, so rejected invocations consume nothing.
 */
export async function validateInvocation(
  bytes: Uint8Array,
  context: ValidationContext,
): Promise<AuthorizedInvocation> {
  if (!isDid(context.executor) || !Number.isSafeInteger(context.now)) {
    throw new TypeError('validation context needs an executor DID and an integer time');
  }
  const invocation = openInvocation(bytes);
  const { payload } = invocation;
  if (!samePrincipal(payload.aud ?? payload.sub, context.executor)) {
    reject('WRONG_EXECUTOR', 'invocation is addressed to another executor');
  }
  assertTime('invocation', payload, context.now);

  const chain = resolveChain(invocation, context.proofs);
  if (chain.length === 0 && !samePrincipal(payload.iss, payload.sub)) {
    reject('INVALID_CLAIM', 'invoker is not the subject and presented no proof');
  }

  let holder = payload.sub;
  for (const [index, delegation] of chain.entries()) {
    const { payload: grant, policy } = delegation;
    assertTime('delegation', grant, context.now);
    if (index === 0 && grant.sub === null) {
      reject('INVALID_CLAIM', 'root delegation has no subject');
    }
    if (grant.sub !== null && !samePrincipal(grant.sub, payload.sub)) {
      reject('INVALID_SUBJECT', 'delegation is about another subject');
    }
    if (!samePrincipal(grant.iss, holder)) {
      reject('INVALID_AUDIENCE', 'delegation was not issued by the previous audience');
    }
    if (!commandCovers(grant.cmd, payload.cmd)) {
      reject('COMMAND_NOT_COVERED', `${grant.cmd} does not cover ${payload.cmd}`);
    }
    if (!matchesPolicy(policy, payload.args)) {
      reject('POLICY_VIOLATION', 'arguments do not satisfy the delegation policy');
    }
    holder = grant.aud;
  }
  if (chain.length > 0 && !samePrincipal(payload.iss, holder)) {
    reject('INVALID_AUDIENCE', 'invoker is not the audience of the last delegation');
  }

  const issuers = chain.map((delegation) => delegation.payload.iss);
  for (const { cid } of chain) {
    let revoked: boolean;
    try {
      revoked = await context.revocation.isRevoked(cid, issuers);
    } catch (cause) {
      return reject('REVOCATION_UNKNOWN', 'revocation status is unavailable', { cause });
    }
    if (revoked !== false) reject('REVOKED', `delegation ${cid} was revoked`);
  }

  if ((await context.replay.checkAndSet(invocation.cid, payload.exp)) !== true) {
    reject('REPLAYED', 'invocation was already used');
  }
  return { invocation, chain };
}

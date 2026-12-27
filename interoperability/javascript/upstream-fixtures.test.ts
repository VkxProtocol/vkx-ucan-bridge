import {
  type ErrorCode,
  MemoryReplayStore,
  matchesPolicy,
  openDelegation,
  openInvocation,
  parsePolicy,
  validateInvocation,
} from '@vkx-ucan-bridge/core';
import { describe, expect, it } from 'vitest';
import delegationFixtures from '../upstream-fixtures/delegation.json' with { type: 'json' };
import invocationFixtures from '../upstream-fixtures/invocation.json' with { type: 'json' };
import policyFixtures from '../upstream-fixtures/policy.json' with { type: 'json' };

const decode = (link: { '/': { bytes: string } }) =>
  Uint8Array.from(Buffer.from(link['/'].bytes, 'base64'));

/** Upstream error name to the code used here. Every upstream name must be listed. */
const CODES: Record<string, ErrorCode> = {
  Expired: 'EXPIRED',
  InvalidAudience: 'INVALID_AUDIENCE',
  InvalidClaim: 'INVALID_CLAIM',
  InvalidSignature: 'INVALID_SIGNATURE',
  InvalidSubject: 'INVALID_SUBJECT',
  MatchError: 'POLICY_VIOLATION',
  TooEarly: 'NOT_YET_VALID',
  UnavailableProof: 'UNAVAILABLE_PROOF',
};

interface Fixture {
  invocation: { '/': { bytes: string } };
  proofs: { '/': { bytes: string } }[];
  time: number;
}

/** The fixtures name no executor, so the one the invocation is addressed to is used. */
function run(fixture: Fixture) {
  const bytes = decode(fixture.invocation);
  return validateInvocation(bytes, {
    executor: executorOf(bytes),
    now: fixture.time,
    proofs: fixture.proofs.map(decode),
    revocation: { isRevoked: async () => false },
    replay: new MemoryReplayStore(),
  });
}

function executorOf(bytes: Uint8Array): string {
  try {
    const { aud, sub } = openInvocation(bytes).payload;
    return aud ?? sub;
  } catch {
    return 'did:example:unreadable';
  }
}

describe('ucan-wg/spec fixtures 1.0.0', () => {
  it.each(delegationFixtures.valid)('delegation: $name', ({ token, cid, envelope }) => {
    const delegation = openDelegation(Uint8Array.from(Buffer.from(token, 'base64')));
    expect(delegation.cid).toBe(cid);
    const { nonce, ...payload } = envelope.payload;
    expect(delegation.payload).toMatchObject(payload);
    expect(Buffer.from(delegation.payload.nonce).toString('base64')).toBe(nonce);
  });

  it.each(invocationFixtures.valid as Fixture[])('accepts invocation: $name', async (fixture) => {
    await expect(run(fixture)).resolves.toBeDefined();
  });

  it.each(invocationFixtures.invalid as (Fixture & { error: { name: string } })[])(
    'rejects invocation: $name',
    async (fixture) => {
      const code = CODES[fixture.error.name];
      expect(code).toBeDefined();
      await expect(run(fixture)).rejects.toMatchObject({ code });
    },
  );

  const policies = (group: 'valid' | 'invalid') =>
    (policyFixtures[group] as { args: unknown; policies: unknown[] }[]).flatMap(
      ({ args, policies: list }) => list.map((policy) => ({ args, policy })),
    );
  it.each(policies('valid'))('policy matches: $policy', ({ args, policy }) => {
    expect(matchesPolicy(parsePolicy(policy), args)).toBe(true);
  });
  it.each(policies('invalid'))('policy does not match: $policy', ({ args, policy }) => {
    expect(matchesPolicy(parsePolicy(policy), args)).toBe(false);
  });
});

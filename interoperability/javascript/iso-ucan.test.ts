import { MemoryReplayStore, matchesPolicy, validateInvocation } from '@vkx-ucan-bridge/core';
import { EdDSASigner } from 'iso-signatures/signers/eddsa.js';
import type { ISigner } from 'iso-signatures/types';
import { Delegation } from 'iso-ucan/delegation';
import { Invocation } from 'iso-ucan/invocation';
import { describe, expect, it } from 'vitest';
import { validateWithIsoUcan, verifierResolver } from './iso-ucan.ts';
import { vectors } from './vectors.ts';

const NOW = 1_800_000_000;

/**
 * Observed differences between iso-ucan 3.0.0 and this prototype. A change on either side fails the
 * test, so the list in docs/specification-gap-analysis.md cannot go stale unnoticed.
 */
const DIVERGENT = new Set(['contested-001']);

describe('iso-ucan 3.0.0 against test-vectors/core.json', () => {
  it.each(vectors)('$id: $description', async (vector) => {
    const accepted = await validateWithIsoUcan(vector).then(
      () => true,
      () => false,
    );
    const agrees = accepted === vector.expected.valid;
    expect(agrees).toBe(!DIVERGENT.has(vector.id));
  });

  it('only disagrees on vectors marked as contested', () => {
    for (const id of DIVERGENT) {
      expect(vectors.find((vector) => vector.id === id)?.contested).toBeDefined();
    }
  });
});

describe('tokens issued by iso-ucan', () => {
  it('are accepted by core, and still bound by the root policy', async () => {
    // iso-ucan's own types reject its signer under exactOptionalPropertyTypes, hence the cast.
    const newSigner = async () => (await EdDSASigner.generate()) as unknown as ISigner<string>;
    const [alice, bob, carol, service] = [
      await newSigner(),
      await newSigner(),
      await newSigner(),
      await newSigner(),
    ];
    const common = { sub: alice.did, cmd: '/pay', exp: NOW + 60, now: NOW };
    const root = await Delegation.create({
      ...common,
      iss: alice,
      aud: bob.did,
      pol: [['<=', '.amount', 10]],
    });
    const child = await Delegation.create({ ...common, iss: bob, aud: carol.did, pol: [] });
    const invocation = await Invocation.create({
      ...common,
      iss: carol,
      aud: service.did,
      args: { amount: 5 },
      prf: [root, child],
      verifierResolver,
    });
    const { chain } = await validateInvocation(invocation.bytes, {
      executor: service.did,
      now: NOW,
      proofs: [root.bytes, child.bytes],
      revocation: { isRevoked: async () => false },
      replay: new MemoryReplayStore(),
    });
    expect(chain.map(({ cid }) => cid)).toEqual([root.cid.toString(), child.cid.toString()]);
    expect(matchesPolicy(chain[0]?.policy ?? [], { amount: 11 })).toBe(false);
  });
});

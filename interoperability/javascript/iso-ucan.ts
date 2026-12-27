import { verifier as ecdsa } from 'iso-signatures/verifiers/ecdsa.js';
import { verifier as eddsa } from 'iso-signatures/verifiers/eddsa.js';
import { Resolver } from 'iso-signatures/verifiers/resolver.js';
import { Delegation } from 'iso-ucan/delegation';
import { Invocation } from 'iso-ucan/invocation';
import { decode, type Vector } from './vectors.ts';

export const verifierResolver = new Resolver({ ...eddsa, ...ecdsa });

/** Validates a vector with iso-ucan, an independent JavaScript implementation. */
export async function validateWithIsoUcan(vector: Vector): Promise<void> {
  const invocation = decode(vector.invocation);
  const options = {
    now: vector.now,
    verifierResolver,
    isRevoked: async (cid: { toString(): string }) =>
      vector.revoked?.includes(cid.toString()) ?? false,
  };
  const proofs = new Map<string, Delegation>();
  for (const proof of vector.proofs) {
    const delegation = await Delegation.from({ bytes: decode(proof), ...options });
    proofs.set(delegation.cid.toString(), delegation);
  }
  await Invocation.from({
    bytes: invocation,
    ...options,
    audience: { did: vector.executor } as never,
    resolveProof: async (cid) => {
      const delegation = proofs.get(cid.toString());
      if (!delegation) throw new Error('proof not available');
      return delegation;
    },
  });
}

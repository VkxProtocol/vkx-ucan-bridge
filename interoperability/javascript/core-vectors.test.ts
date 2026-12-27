import { MemoryReplayStore, validateInvocation } from '@vkx-ucan-bridge/core';
import { describe, expect, it } from 'vitest';
import { decode, vectors } from './vectors.ts';

describe('core against test-vectors/core.json', () => {
  it('has unique ids', () => {
    expect(new Set(vectors.map(({ id }) => id)).size).toBe(vectors.length);
  });

  it.each(vectors)('$id: $description', async (vector) => {
    const run = validateInvocation(decode(vector.invocation), {
      executor: vector.executor,
      now: vector.now,
      proofs: vector.proofs.map(decode),
      revocation: { isRevoked: async (cid) => vector.revoked?.includes(cid) ?? false },
      replay: new MemoryReplayStore(),
    });
    if (vector.expected.valid) await expect(run).resolves.toBeDefined();
    else await expect(run).rejects.toMatchObject({ code: vector.expected.code });
  });
});

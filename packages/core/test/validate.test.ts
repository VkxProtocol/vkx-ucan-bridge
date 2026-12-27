import * as dagCbor from '@ipld/dag-cbor';
import { describe, expect, it } from 'vitest';
import {
  computeCid,
  encodeVarsig,
  issueInvocation,
  MemoryReplayStore,
  type Signer,
  validateInvocation,
} from '../src/index.ts';
import {
  agent,
  context,
  grant,
  invoke,
  NOW,
  outsider,
  owner,
  service,
  signer,
  subAgent,
} from './helpers.ts';

const code = (expected: string) => expect.objectContaining({ code: expected });

/** Seals arbitrary content, to build tokens the issuing API refuses to create. */
async function sealRaw(issuer: Signer, tag: string, payload: object, header?: Uint8Array) {
  const body = { h: header ?? encodeVarsig(issuer.algorithm), [tag]: payload };
  return dagCbor.encode([await issuer.sign(dagCbor.encode(body)), body]);
}

describe('accepted invocations', () => {
  it('accepts a delegated invocation and returns the root-first chain', async () => {
    const root = await grant();
    const child = await grant({ aud: subAgent.did, cmd: '/pay/transfer' }, agent);
    const token = await invoke([computeCid(root), computeCid(child)], {}, subAgent);
    const result = await validateInvocation(token, context([child, root]));
    expect(result.chain.map((link) => link.cid)).toEqual([
      computeCid(root).toString(),
      computeCid(child).toString(),
    ]);
  });

  it.each(['Ed25519', 'ES256', 'ES256K'] as const)('verifies %s issuers', async (algorithm) => {
    const issuer = signer(7, algorithm);
    const root = await grant({ sub: issuer.did }, issuer);
    const token = await invoke([computeCid(root)], { sub: issuer.did });
    await expect(validateInvocation(token, context([root]))).resolves.toBeDefined();
  });
});

describe('issuer, audience and subject', () => {
  it('refuses to act on an invocation addressed to another service', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)]);
    await expect(
      validateInvocation(token, context([root], { executor: outsider.did })),
    ).rejects.toEqual(code('WRONG_EXECUTOR'));
  });

  it('rejects a stolen delegation used by someone who is not its audience', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)], {}, outsider);
    await expect(validateInvocation(token, context([root]))).rejects.toEqual(
      code('INVALID_AUDIENCE'),
    );
  });

  it('rejects a delegation issued by a party the subject never authorised', async () => {
    const forged = await grant({}, outsider);
    const token = await invoke([computeCid(forged)]);
    await expect(validateInvocation(token, context([forged]))).rejects.toEqual(
      code('INVALID_AUDIENCE'),
    );
  });

  it('rejects a proof about another subject', async () => {
    const root = await grant({ sub: outsider.did });
    const token = await invoke([computeCid(root)]);
    await expect(validateInvocation(token, context([root]))).rejects.toEqual(
      code('INVALID_SUBJECT'),
    );
  });

  it('rejects an invoker without proof', async () => {
    await expect(validateInvocation(await invoke([]), context([]))).rejects.toEqual(
      code('INVALID_CLAIM'),
    );
  });

  it('fails closed for issuers whose DID method cannot be resolved', async () => {
    const impostor = { ...owner, did: 'did:web:owner.example' };
    const root = await grant({}, impostor);
    const token = await invoke([computeCid(root)]);
    await expect(validateInvocation(token, context([root]))).rejects.toEqual(code('UNSUPPORTED'));
  });
});

describe('time bounds', () => {
  it.each([
    ['at the expiry second', NOW, NOW, null],
    ['after expiry', NOW - 1, undefined, 'EXPIRED'],
    ['before nbf', NOW + 60, NOW + 1, 'NOT_YET_VALID'],
  ])('%s', async (_label, exp, nbf, expected) => {
    const root = await grant({ exp, ...(nbf === undefined ? {} : { nbf }) });
    const run = validateInvocation(await invoke([computeCid(root)]), context([root]));
    if (expected) await expect(run).rejects.toEqual(code(expected));
    else await expect(run).resolves.toBeDefined();
  });

  it('rejects an expired invocation under a valid delegation', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)], { exp: NOW - 1 });
    await expect(validateInvocation(token, context([root]))).rejects.toEqual(code('EXPIRED'));
  });
});

describe('attenuation', () => {
  it.each([
    ['/', true],
    ['/pay', true],
    ['/pay/transfer', true],
    ['/pay/transfer/all', false],
    ['/payroll', false],
    ['/p', false],
  ])('command %s covers /pay/transfer: %s', async (cmd, allowed) => {
    const root = await grant({ cmd });
    const run = validateInvocation(await invoke([computeCid(root)]), context([root]));
    if (allowed) await expect(run).resolves.toBeDefined();
    else await expect(run).rejects.toEqual(code('COMMAND_NOT_COVERED'));
  });

  it('keeps enforcing the parent policy when a child delegation drops it', async () => {
    const root = await grant({ pol: [['<=', '.amount', 10]] });
    const child = await grant({ aud: subAgent.did, pol: [] }, agent);
    const prf = [computeCid(root), computeCid(child)];
    const token = await invoke(prf, { args: { amount: 11 } }, subAgent);
    await expect(validateInvocation(token, context([root, child]))).rejects.toEqual(
      code('POLICY_VIOLATION'),
    );
  });
});

describe('revocation and replay', () => {
  it('rejects a revoked delegation and passes the chain issuers to the checker', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)]);
    const isRevoked = async (cid: string, issuers: readonly string[]) =>
      cid === computeCid(root).toString() && issuers.includes(owner.did);
    await expect(
      validateInvocation(token, context([root], { revocation: { isRevoked } })),
    ).rejects.toEqual(code('REVOKED'));
  });

  it('fails closed when revocation status is unavailable', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)]);
    const isRevoked = async () => Promise.reject(new Error('offline'));
    await expect(
      validateInvocation(token, context([root], { revocation: { isRevoked } })),
    ).rejects.toEqual(code('REVOCATION_UNKNOWN'));
  });

  it('accepts exactly one of many concurrent copies', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)]);
    const shared = context([root]);
    const runs = await Promise.allSettled(
      Array.from({ length: 20 }, () => validateInvocation(token, shared)),
    );
    expect(runs.filter((run) => run.status === 'fulfilled')).toHaveLength(1);
    for (const run of runs) {
      if (run.status === 'rejected') expect(run.reason).toEqual(code('REPLAYED'));
    }
  });

  it('does not consume an invocation that was rejected', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)]);
    const replay = new MemoryReplayStore();
    await expect(validateInvocation(token, context([], { replay }))).rejects.toEqual(
      code('UNAVAILABLE_PROOF'),
    );
    await expect(validateInvocation(token, context([root], { replay }))).resolves.toBeDefined();
  });
});

describe('signatures and malformed input', () => {
  it('rejects every single-byte change to an invocation', async () => {
    const root = await grant();
    const token = await invoke([computeCid(root)]);
    for (let i = 0; i < token.length; i++) {
      const mutated = Uint8Array.from(token);
      mutated[i] = (mutated[i] as number) ^ 1;
      await expect(validateInvocation(mutated, context([root])), `byte ${i}`).rejects.toThrow();
    }
  });

  it('rejects a high-S ECDSA signature that would otherwise verify', async () => {
    const issuer = signer(7, 'ES256K');
    const root = await grant({ sub: issuer.did }, issuer);
    const [signature, body] = dagCbor.decode<[Uint8Array, unknown]>(root);
    const order = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
    const s = BigInt(`0x${Buffer.from(signature.subarray(32)).toString('hex')}`);
    const flipped = Buffer.from((order - s).toString(16).padStart(64, '0'), 'hex');
    const malleated = dagCbor.encode([
      Uint8Array.from([...signature.subarray(0, 32), ...flipped]),
      body,
    ]);
    const token = await invoke([computeCid(malleated)], { sub: issuer.did });
    await expect(validateInvocation(token, context([malleated]))).rejects.toEqual(
      code('INVALID_SIGNATURE'),
    );
  });

  it('rejects a varsig header that does not match the issuer key', async () => {
    const payload = { sub: owner.did, cmd: '/pay', args: {}, prf: [], nonce: Uint8Array.of(1) };
    const token = await sealRaw(
      owner,
      'ucan/inv@1.0.0',
      { iss: owner.did, exp: null, ...payload },
      encodeVarsig('ES256K'),
    );
    await expect(validateInvocation(token, context([]))).rejects.toEqual(code('INVALID_SIGNATURE'));
  });

  it('rejects a delegation presented as an invocation', async () => {
    await expect(validateInvocation(await grant(), context([]))).rejects.toEqual(code('MALFORMED'));
  });

  it('rejects unknown fields, because they could be restrictions', async () => {
    const token = await sealRaw(owner, 'ucan/inv@1.0.0', {
      iss: owner.did,
      sub: owner.did,
      cmd: '/pay',
      args: {},
      prf: [],
      nonce: Uint8Array.of(1),
      exp: null,
      nbf: NOW + 100,
    });
    await expect(validateInvocation(token, context([]))).rejects.toEqual(code('MALFORMED'));
  });

  it.each([
    ['empty', new Uint8Array()],
    ['not CBOR', Uint8Array.of(0xff, 0xff)],
    ['deeply nested', new Uint8Array(60_000).fill(0x81)],
    ['oversized', new Uint8Array(64 * 1024 + 1)],
    ['non-minimal integer', Uint8Array.of(0x82, 0x18, 0x01, 0x01)],
  ])('rejects %s bytes as malformed', async (_label, bytes) => {
    await expect(validateInvocation(bytes, context([]))).rejects.toEqual(code('MALFORMED'));
  });

  it('refuses to issue a malformed command', async () => {
    await expect(
      issueInvocation(agent, {
        sub: owner.did,
        aud: service.did,
        cmd: '/Pay/',
        args: {},
        prf: [],
        nonce: Uint8Array.of(1),
        exp: null,
      }),
    ).rejects.toEqual(code('MALFORMED'));
  });
});

import {
  createLocalSigner,
  type DelegationPayload,
  type InvocationPayload,
  issueDelegation,
  issueInvocation,
  MemoryReplayStore,
  type Signer,
  type ValidationContext,
} from '../src/index.ts';

export const NOW = 1_800_000_000;

/** Public, constant test seeds. They must never hold value. */
export const signer = (seed: number, algorithm: Signer['algorithm'] = 'Ed25519') =>
  createLocalSigner(algorithm, new Uint8Array(32).fill(seed));

export const owner = signer(1);
export const agent = signer(2);
export const subAgent = signer(3);
export const service = signer(4);
export const outsider = signer(5);

export const grant = (
  overrides: Partial<DelegationPayload> = {},
  issuer: Signer = owner,
): Promise<Uint8Array> =>
  issueDelegation(issuer, {
    aud: agent.did,
    sub: owner.did,
    cmd: '/pay',
    pol: [],
    nonce: Uint8Array.of(1),
    exp: NOW + 3600,
    ...overrides,
  });

export const invoke = (
  prf: InvocationPayload['prf'],
  overrides: Partial<InvocationPayload> = {},
  invoker: Signer = agent,
): Promise<Uint8Array> =>
  issueInvocation(invoker, {
    sub: owner.did,
    aud: service.did,
    cmd: '/pay/transfer',
    args: {},
    prf,
    nonce: Uint8Array.of(9),
    exp: NOW + 60,
    ...overrides,
  });

export const context = (
  proofs: readonly Uint8Array[],
  overrides: Partial<ValidationContext> = {},
): ValidationContext => ({
  executor: service.did,
  now: NOW,
  proofs,
  revocation: { isRevoked: async () => false },
  replay: new MemoryReplayStore(),
  ...overrides,
});

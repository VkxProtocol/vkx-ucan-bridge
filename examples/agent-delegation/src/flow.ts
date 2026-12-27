import {
  type AuthorizationError,
  computeCid,
  createLocalSigner,
  issueDelegation,
  issueInvocation,
  MemoryReplayStore,
  MemorySpendingLedger,
  type ReplayStore,
  type RevocationChecker,
  reserveSpending,
  type SpendingLedger,
  validateInvocation,
} from '@vkx-ucan-bridge/core';

/** Amounts are in millionths of a token. "TEST" is not a real asset. */
export const TOKEN = 'TEST';
const DAY = 86_400;

/** Constant public seeds, for a reproducible demo only. */
export const owner = createLocalSigner('Ed25519', new Uint8Array(32).fill(0xa1));
export const agent = createLocalSigner('Ed25519', new Uint8Array(32).fill(0xa2));
export const service = createLocalSigner('Ed25519', new Uint8Array(32).fill(0xa3));

/** The owner lets the agent spend up to 10 TEST in total, at most 5 at a time, for 7 days. */
export const delegateToAgent = (now: number) =>
  issueDelegation(owner, {
    aud: agent.did,
    sub: owner.did,
    cmd: '/pay/transfer',
    pol: [
      ['==', '.token', TOKEN],
      ['==', '.to', 'storage-provider-demo'],
      ['<=', '.amount', 5_000_000],
      ['<=', '.budget', 10_000_000],
    ],
    nonce: Uint8Array.of(1),
    exp: now + 7 * DAY,
  });

export const invokePayment = (
  delegation: Uint8Array,
  now: number,
  sequence: number,
  args: Record<string, unknown>,
) =>
  issueInvocation(agent, {
    sub: owner.did,
    aud: service.did,
    cmd: '/pay/transfer',
    args: { token: TOKEN, to: 'storage-provider-demo', budget: 10_000_000, ...args },
    prf: [computeCid(delegation)],
    nonce: Uint8Array.of(sequence),
    exp: now + 60,
  });

/** SIMULATION. No network call is made and no asset moves. */
export type Settle = (amount: number) => Promise<'settled' | 'not-sent' | 'unknown'>;

export class PaymentService {
  readonly revoked = new Set<string>();
  readonly ledger = new MemorySpendingLedger();
  readonly #replay: ReplayStore = new MemoryReplayStore();
  readonly #revocation: RevocationChecker = {
    isRevoked: async (cid) => this.revoked.has(cid),
  };
  readonly #settle: Settle;

  constructor(settle: Settle) {
    this.#settle = settle;
  }

  async handle(invocation: Uint8Array, proofs: Uint8Array[], now: number): Promise<string> {
    const authorized = await validateInvocation(invocation, {
      executor: service.did,
      now,
      proofs,
      revocation: this.#revocation,
      replay: this.#replay,
    });
    const ledger: SpendingLedger = this.ledger;
    const reservation = await reserveSpending(authorized, ledger);
    const outcome = await this.#settle(authorized.invocation.payload.args.amount as number);
    if (outcome === 'settled') await ledger.commit(reservation);
    if (outcome === 'not-sent') await ledger.release(reservation);
    // 'unknown' keeps the reservation, so an unconfirmed payment cannot be spent twice.
    return outcome;
  }
}

export async function runDemo(now: number): Promise<[step: string, outcome: string][]> {
  const delegation = await delegateToAgent(now);
  const payments = new PaymentService(async () => 'settled');
  const results: [string, string][] = [];
  const attempt = async (step: string, token: Uint8Array, at = now) => {
    const outcome = await payments
      .handle(token, [delegation], at)
      .catch((error: AuthorizationError) => `refused: ${error.code}`);
    results.push([step, outcome]);
  };

  const first = await invokePayment(delegation, now, 1, { amount: 5_000_000 });
  await attempt('agent pays 5 TEST', first);
  await attempt('the same invocation is sent again', first);
  await attempt(
    'agent tries 6 TEST in one payment',
    await invokePayment(delegation, now, 2, { amount: 6_000_000 }),
  );
  await attempt(
    'agent tries another recipient',
    await invokePayment(delegation, now, 3, { amount: 1, to: 'someone-else' }),
  );
  await attempt(
    'agent pays 4 TEST (9 of 10 used)',
    await invokePayment(delegation, now, 4, { amount: 4_000_000 }),
  );
  await attempt(
    'agent tries 2 TEST (would reach 11)',
    await invokePayment(delegation, now, 5, { amount: 2_000_000 }),
  );
  const later = now + 8 * DAY;
  await attempt(
    'agent tries after the 7 days',
    await invokePayment(delegation, later, 6, { amount: 1 }),
    later,
  );
  payments.revoked.add(computeCid(delegation).toString());
  await attempt(
    'agent tries after revocation',
    await invokePayment(delegation, now, 7, { amount: 1 }),
  );
  return results;
}

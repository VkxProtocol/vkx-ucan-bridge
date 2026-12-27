import { describe, expect, it } from 'vitest';
import {
  computeCid,
  MemorySpendingLedger,
  reserveSpending,
  type SpendingLedger,
  spendingEntries,
  validateInvocation,
} from '../src/index.ts';
import { agent, context, grant, invoke, owner, subAgent } from './helpers.ts';

const code = (expected: string) => expect.objectContaining({ code: expected });
let nonce = 0;

async function authorize(
  proofs: Uint8Array[],
  args: Record<string, unknown>,
  invoker = proofs.length > 1 ? subAgent : agent,
) {
  const token = await invoke(
    proofs.map(computeCid),
    { args, nonce: Uint8Array.of(1, nonce++) },
    invoker,
  );
  return validateInvocation(token, context(proofs));
}

const pay = async (ledger: SpendingLedger, proofs: Uint8Array[], amount: number, budget: number) =>
  reserveSpending(await authorize(proofs, { amount, budget }), ledger);

describe('cumulative spending', () => {
  it('stops at the signed budget even though each payment is within policy', async () => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    const ledger = new MemorySpendingLedger();
    await pay(ledger, [root], 60, 100);
    await pay(ledger, [root], 40, 100);
    await expect(pay(ledger, [root], 1, 100)).rejects.toEqual(code('SPENDING_LIMIT_EXCEEDED'));
    expect(ledger.spent(computeCid(root).toString())).toBe(100);
  });

  it('does not let the invoker raise the budget', async () => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    await expect(pay(new MemorySpendingLedger(), [root], 1, 101)).rejects.toEqual(
      code('POLICY_VIOLATION'),
    );
  });

  it('charges a sub-delegation to both its own and the parent budget', async () => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    const child = await grant({ aud: subAgent.did, pol: [['<=', '.budget', 30]] }, agent);
    const ledger = new MemorySpendingLedger();
    await pay(ledger, [root, child], 30, 30);
    await expect(pay(ledger, [root, child], 1, 30)).rejects.toEqual(
      code('SPENDING_LIMIT_EXCEEDED'),
    );
    await pay(ledger, [root], 70, 100);
    await expect(pay(ledger, [root], 1, 100)).rejects.toEqual(code('SPENDING_LIMIT_EXCEEDED'));
  });

  it('holds under concurrent requests', async () => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    const ledger = new MemorySpendingLedger();
    const runs = await Promise.allSettled(
      Array.from({ length: 25 }, () => pay(ledger, [root], 10, 100)),
    );
    expect(runs.filter((run) => run.status === 'fulfilled')).toHaveLength(10);
    expect(ledger.spent(computeCid(root).toString())).toBe(100);
  });

  it('returns released amounts once, and keeps committed ones', async () => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    const ledger = new MemorySpendingLedger();
    const first = await pay(ledger, [root], 100, 100);
    await ledger.release(first);
    await expect(ledger.release(first)).rejects.toThrow();
    const second = await pay(ledger, [root], 100, 100);
    await ledger.commit(second);
    await expect(ledger.release(second)).rejects.toThrow();
    expect(ledger.spent(computeCid(root).toString())).toBe(100);
  });

  it('does not overflow near the safe integer limit', async () => {
    const max = Number.MAX_SAFE_INTEGER;
    const root = await grant({ pol: [['<=', '.budget', max]] });
    const ledger = new MemorySpendingLedger();
    await pay(ledger, [root], max, max);
    await expect(pay(ledger, [root], 1, max)).rejects.toEqual(code('SPENDING_LIMIT_EXCEEDED'));
  });
});

describe('spending inputs', () => {
  it.each([0, -5, 1.5, '10', null, 2n ** 60n])('rejects amount %s', async (amount) => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    const authorized = await authorize([root], { amount, budget: 100 });
    expect(() => spendingEntries(authorized)).toThrow(code('MALFORMED'));
  });

  it('rejects a root delegation without a budget', async () => {
    const authorized = await authorize([await grant()], { amount: 1, budget: 1 });
    expect(() => spendingEntries(authorized)).toThrow(code('SPENDING_LIMIT_MISSING'));
  });

  it('rejects spending with no delegation at all', async () => {
    const authorized = await authorize([], { amount: 1, budget: 1 }, owner);
    expect(() => spendingEntries(authorized)).toThrow(code('SPENDING_LIMIT_MISSING'));
  });

  it.each([
    [[['==', '.budget', 30]]],
    [[['and', [['<=', '.budget', 30]]]]],
    [[['not', ['>', '.budget', 30]]]],
    [[['<=', '.budget?', 30]]],
    [[['all', '.[]', ['<=', '.', 30]]]],
    [[['!=', '.', 'x']]],
  ])('refuses the ambiguous budget constraint %j', async (pol) => {
    const root = await grant({ pol: [['<=', '.budget', 100]] });
    const child = await grant({ aud: subAgent.did, pol }, agent);
    const authorized = await authorize([root, child], { amount: 1, budget: 30 });
    expect(() => spendingEntries(authorized)).toThrow(code('UNSUPPORTED'));
  });
});

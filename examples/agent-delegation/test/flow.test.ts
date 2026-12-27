import { computeCid } from '@vkx-ucan-bridge/core';
import { describe, expect, it } from 'vitest';
import { delegateToAgent, invokePayment, PaymentService, runDemo } from '../src/flow.ts';

const NOW = 1_800_000_000;

describe('agent delegation example', () => {
  it('allows only what the owner signed', async () => {
    expect((await runDemo(NOW)).map(([, outcome]) => outcome)).toEqual([
      'settled',
      'refused: REPLAYED',
      'refused: POLICY_VIOLATION',
      'refused: POLICY_VIOLATION',
      'settled',
      'refused: SPENDING_LIMIT_EXCEEDED',
      'refused: EXPIRED',
      'refused: REVOKED',
    ]);
  });

  it.each([
    ['settled', 5_000_000],
    ['unknown', 5_000_000],
    ['not-sent', 0],
  ] as const)('after a %s payment, %i stays spent', async (outcome, spent) => {
    const delegation = await delegateToAgent(NOW);
    const payments = new PaymentService(async () => outcome);
    const token = await invokePayment(delegation, NOW, 1, { amount: 5_000_000 });
    await payments.handle(token, [delegation], NOW);
    expect(payments.ledger.spent(computeCid(delegation).toString())).toBe(spent);
  });

  it('keeps the amount reserved when settlement throws', async () => {
    const delegation = await delegateToAgent(NOW);
    const payments = new PaymentService(async () => Promise.reject(new Error('timeout')));
    const token = await invokePayment(delegation, NOW, 1, { amount: 5_000_000 });
    await expect(payments.handle(token, [delegation], NOW)).rejects.toThrow('timeout');
    expect(payments.ledger.spent(computeCid(delegation).toString())).toBe(5_000_000);
  });
});

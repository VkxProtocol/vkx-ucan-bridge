import { AuthorizationError } from './errors.ts';
import type { Statement } from './policy.ts';
import type { AuthorizedInvocation } from './validate.ts';

/**
 * EXPERIMENTAL convention, not part of UCAN.
 *
 * UCAN policies are stateless: `["<=", ".amount", 10]` caps one payment, not the total. Following
 * the delegation spec's advice to surface such conditions in the arguments, the invoker states a
 * `budget` and each delegation caps it with a top-level `["<=", ".budget", N]`. N is covered by the
 * delegator's signature, and the executor keeps the running total per delegation CID.
 *
 * Amounts are integers in the smallest unit the profile defines and must be safe integers, because
 * go-ucan rejects anything outside 53 bits.
 *
 * A delegation that constrains `budget` in any other form is refused. Its policy would still pass or
 * fail per invocation, but the delegator would wrongly believe a cumulative cap was in force.
 */
export interface SpendingEntry {
  delegation: string;
  amount: number;
  limit: number;
}

export interface SpendingLedger {
  /**
   * Atomically reserves every entry, or none. Resolves to a reservation id, or null when any total
   * would pass its limit.
   */
  reserve(entries: readonly SpendingEntry[]): Promise<string | null>;
  /** The payment happened. The amount stays spent. */
  commit(reservation: string): Promise<void>;
  /** The payment certainly did not happen. Never call this when the outcome is unknown. */
  release(reservation: string): Promise<void>;
}

function budgetLimit(statement: Statement): number | null {
  if ('statements' in statement) {
    statement.statements.forEach(refuseBudget);
    return null;
  }
  if (statement.op === 'not') {
    refuseBudget(statement.statement);
    return null;
  }
  const [first, ...rest] = statement.selector;
  const touchesBudget = first?.kind !== 'field' || first.key === 'budget';
  if (!touchesBudget) return null;
  const { op } = statement;
  if (op !== '<=' || first?.kind !== 'field' || first.optional || rest.length > 0) {
    throw new AuthorizationError('UNSUPPORTED', 'budget must be capped by a top-level "<="');
  }
  if (!Number.isSafeInteger(statement.value) || Number(statement.value) < 0) {
    throw new AuthorizationError('MALFORMED', 'budget limit must be a safe integer');
  }
  return Number(statement.value);
}

function refuseBudget(statement: Statement): void {
  if (budgetLimit(statement) !== null) {
    throw new AuthorizationError('UNSUPPORTED', 'budget must be capped by a top-level "<="');
  }
}

export function spendingEntries({ invocation, chain }: AuthorizedInvocation): SpendingEntry[] {
  const { amount } = invocation.payload.args;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new AuthorizationError('MALFORMED', 'amount must be a positive safe integer');
  }
  const entries: SpendingEntry[] = [];
  for (const [index, { cid, policy }] of chain.entries()) {
    const limits = policy.map(budgetLimit).filter((limit) => limit !== null);
    if (limits.length > 0) {
      entries.push({ delegation: cid, amount, limit: Math.min(...limits) });
    } else if (index === 0) {
      throw new AuthorizationError('SPENDING_LIMIT_MISSING', 'root delegation sets no budget');
    }
  }
  if (entries.length === 0) {
    throw new AuthorizationError('SPENDING_LIMIT_MISSING', 'spending requires a delegated budget');
  }
  return entries;
}

export async function reserveSpending(
  authorized: AuthorizedInvocation,
  ledger: SpendingLedger,
): Promise<string> {
  const reservation = await ledger.reserve(spendingEntries(authorized));
  if (reservation === null) {
    throw new AuthorizationError('SPENDING_LIMIT_EXCEEDED', 'cumulative budget exceeded');
  }
  return reservation;
}

/**
 * Single-process reference ledger. `reserve` never yields between check and write, which makes it
 * atomic inside one process only. It is neither durable nor shared.
 */
export class MemorySpendingLedger implements SpendingLedger {
  readonly #spent = new Map<string, number>();
  readonly #pending = new Map<string, readonly SpendingEntry[]>();
  #next = 0;

  async reserve(entries: readonly SpendingEntry[]): Promise<string | null> {
    const totals = new Map<string, number>();
    for (const { delegation, amount, limit } of entries) {
      const spent = totals.get(delegation) ?? this.#spent.get(delegation) ?? 0;
      if (amount > limit - spent) return null;
      totals.set(delegation, spent + amount);
    }
    for (const [delegation, total] of totals) this.#spent.set(delegation, total);
    const id = String(this.#next++);
    this.#pending.set(id, entries);
    return id;
  }

  async commit(reservation: string): Promise<void> {
    this.#take(reservation);
  }

  async release(reservation: string): Promise<void> {
    for (const { delegation, amount } of this.#take(reservation)) {
      this.#spent.set(delegation, (this.#spent.get(delegation) ?? 0) - amount);
    }
  }

  spent(delegation: string): number {
    return this.#spent.get(delegation) ?? 0;
  }

  #take(reservation: string): readonly SpendingEntry[] {
    const entries = this.#pending.get(reservation);
    if (!entries) throw new Error('unknown or already settled reservation');
    this.#pending.delete(reservation);
    return entries;
  }
}

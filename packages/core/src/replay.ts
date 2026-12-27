/**
 * Records invocation CIDs. `checkAndSet` MUST be a single atomic operation: with a separate
 * read and write, two concurrent copies of one invocation would both be accepted.
 */
export interface ReplayStore {
  /** Returns true when the CID was recorded now, false when it had been seen before. */
  checkAndSet(cid: string, expiresAt: number | null): Promise<boolean>;
}

/**
 * Single-process reference store. It is not durable and not shared, so a restart or a second
 * instance forgets what was seen. Entries are kept even after expiry.
 */
export class MemoryReplayStore implements ReplayStore {
  readonly #seen = new Set<string>();

  async checkAndSet(cid: string): Promise<boolean> {
    if (this.#seen.has(cid)) return false;
    this.#seen.add(cid);
    return true;
  }
}

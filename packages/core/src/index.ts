export { samePrincipal } from './did.ts';
export { AuthorizationError, type ErrorCode } from './errors.ts';
export { matchesPolicy, parsePolicy, type Statement } from './policy.ts';
export { MemoryReplayStore, type ReplayStore } from './replay.ts';
export { createLocalSigner, type Signer } from './signature.ts';
export {
  MemorySpendingLedger,
  reserveSpending,
  type SpendingEntry,
  type SpendingLedger,
  spendingEntries,
} from './spending.ts';
export {
  commandCovers,
  computeCid,
  type Delegation,
  type DelegationPayload,
  type Invocation,
  type InvocationPayload,
  issueDelegation,
  issueInvocation,
  openDelegation,
  openInvocation,
} from './token.ts';
export {
  type AuthorizedInvocation,
  type RevocationChecker,
  type ValidationContext,
  validateInvocation,
} from './validate.ts';
export { decodeVarsig, encodeVarsig, type SignatureAlgorithm } from './varsig.ts';

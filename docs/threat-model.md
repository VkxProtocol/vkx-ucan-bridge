# Threat model

Scope: the prototype in `packages/core` and the planned EIP-712, WebAuthn, receipt and Filecoin Pay work.
No independent review has been done.

**Assets:** the owner's funds and authority, the integrity of execution records.

**Attackers considered:** a malicious or compromised agent, someone who intercepts tokens, a malicious
sub-delegate, a hostile website, and a careless or dishonest executor.

**Assumed:** the owner's signing device shows the truth and keeps its key, the executor's clock is
right, and the noble and DAG-CBOR libraries are correct.

Status: **Covered** by the prototype with tests, **Partial** when the integrator must supply something,
**Planned** when nothing exists yet.

| #   | Threat                                                                                                           | Defence                                                                                                                               | Status                                         |
| --- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| T1  | **Signature substitution.** A signature is altered, reused with another algorithm, or malleated to get a new CID | The header is signed and must match the issuer's key type. Only canonical signatures pass                                             | Covered                                        |
| T2  | **Confused deputy.** A service acts on an invocation meant for another                                           | The executor must be the invocation's audience or subject                                                                             | Covered                                        |
| T3  | **Unauthorized delegation.** A stranger issues a proof, or a sub-delegate widens its power                       | Chain rooted at the subject, aligned issuers, every command and policy enforced                                                       | Covered                                        |
| T4  | **Replay** of a valid invocation                                                                                 | CID recorded atomically before execution                                                                                              | Partial: needs a durable shared store          |
| T5  | **Spending-limit bypass** by many small payments, negative amounts, or a raised budget                           | Signed ceiling, positive safe integers, running total per delegation                                                                  | Partial: same store requirement                |
| T6  | **Race conditions** between concurrent requests                                                                  | Single-step reserve and record operations                                                                                             | Partial: atomic within one process             |
| T7  | **Slow revocation.** A revoked delegation is still accepted                                                      | Checked on every invocation, and an error refuses                                                                                     | Partial: checker supplied by the integrator    |
| T8  | **WebAuthn origin and challenge** abuse, such as an assertion obtained by another site                           | Exact origin, relying-party hash, type and challenge checks                                                                           | Planned, M2                                    |
| T9  | **Receipt forgery** or a receipt for something that did not happen                                               | Receipts signed by the executor and bound to the invocation CID                                                                       | Planned, M3                                    |
| T10 | **Malformed input** meant to crash, slow down or confuse the parser                                              | Size, depth and chain limits, canonical encoding, linear pattern matching, own properties only                                        | Covered                                        |
| T11 | **Private-key exposure**                                                                                         | Agents never get the owner's key. No key is read from disk or environment. Secret scanning in CI                                      | Partial: the local signer keeps keys in memory |
| T12 | **Supply chain**                                                                                                 | Three pinned runtime dependencies, lockfile, and in CI: no install scripts, audit, registry signature check, actions pinned by commit | Partial                                        |

## Known limitations

- **In-memory stores.** After a restart, or with two instances, a used invocation would be accepted again
  and totals would start from zero. Production use needs a shared database with an atomic insert and an
  atomic conditional update.
- **Failure after the CID is recorded.** If the budget check or the payment then fails, the invocation
  cannot be retried. The agent must sign a new one. This is deliberate.
- **Time of check.** A revocation or expiry that lands between validation and settlement is not seen.
- **Same intent, two tokens.** An agent can sign the same payment twice with different nonces. These are
  two payments, limited only by the budget.
- **Revocation tokens are not verified here.** The checker is told the issuers in the chain and must verify
  that the revoker is one of them.
- **Negated policies.** `["not", ...]` over a selector that does not resolve is true, as the
  specification implies. Policy authors should prefer positive conditions.
- **No confidentiality.** Tokens are signed, not encrypted. A delegation reveals its parties and limits.
- **Dishonest executor.** Off-chain checks cannot stop a service from misusing the on-chain allowance it
  holds. Keep that allowance small.
- **Forged readable text (planned work).** With EIP-712, the text a wallet shows must be rebuilt by the
  verifier, or it could differ from the authority granted.

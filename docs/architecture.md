# Architecture

## Roles

| Role               | Holds                                            | Trusted to                        |
| ------------------ | ------------------------------------------------ | --------------------------------- |
| Owner (subject)    | Wallet or passkey                                | Decide what is delegated          |
| Agent (invoker)    | Its own key                                      | Nothing beyond the delegation     |
| Executor (service) | State and, later, the Filecoin Pay operator role | Enforce every check before acting |

Validation happens off-chain. A dishonest executor can ignore it, so the on-chain allowance given to the
executor remains the last limit. See [filecoin-integration.md](filecoin-integration.md).

## Validation order

`validateInvocation` in [validate.ts](../packages/core/src/validate.ts) runs these steps and stops at the
first failure:

1. Size limit, DAG-CBOR decoding, and a re-encoding that must give the same bytes.
2. Envelope shape, exact payload tag and varsig header, then the issuer signature.
3. Known fields with valid types. Unknown fields are refused, because they could be restrictions.
4. Executor: `aud`, or `sub` when there is no `aud`, must be this service.
5. Time bounds of the invocation.
6. Proofs, located by the CID computed from the bytes received, and verified like step 1 to 3.
7. For each delegation from the root: time, subject, issuer alignment, command and policy.
8. Revocation. An error counts as a refusal.
9. Replay. The CID is recorded in one atomic step, last, so refused invocations consume nothing.

All context fields are required by the type system. A caller cannot forget the replay store.

## Cumulative spending

This is an experimental convention, not part of UCAN. The delegation specification suggests putting
conditions that depend on outside state into the arguments. Following that:

- the invoker states `amount` and `budget` in the arguments;
- each delegation caps the total with a top-level `["<=", ".budget", N]`, which its issuer signs;
- the root delegation must have such a cap;
- the executor keeps one running total per delegation CID and charges a payment to every capped
  delegation in the chain, all or none.

A sub-delegation can lower the total and can never escape the parent's. Any other form of constraint on
`budget` is refused, because it would look like a cumulative cap without being one.

Amounts are reserved before execution. They are released only when the payment certainly did not happen.
An unknown outcome keeps the amount reserved.

The ledger adds amounts without looking at the asset. A delegation should therefore also fix the token,
as the example does.

## Choices and limits

- **Built on DAG-CBOR and noble libraries, not on an existing UCAN library.** Planned EIP-712 and WebAuthn
  headers need changes inside envelope verification, and iso-ucan accepts a closed list of algorithms. The
  cost is a second implementation of chain validation. The upstream fixtures and the iso-ucan cross-check
  keep it honest. M1 should decide whether to contribute to iso-ucan instead.
- **Only `did:key` issuers.** `did:pkh`, used for EVM addresses, belongs to the EIP-712 work.
- **Numbers.** A token that encodes a whole number as a float, such as `1.0`, fails the re-encoding check
  and is refused.
- **Clock.** No tolerance is added. The caller supplies the time.

## Planned signature profiles

Neither exists yet, and no code point has been invented for them.

- **EIP-712.** Readable fields plus a commitment to the whole signature payload, including the varsig
  header. The verifier rebuilds the typed data from the UCAN and never trusts text sent with it.
- **WebAuthn.** The challenge commits to the signature payload. The verifier checks the type, the
  challenge, the origin, the relying-party hash, user presence and, by policy, user verification.

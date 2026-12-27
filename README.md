# VKX UCAN Bridge

[![CI](https://github.com/VkxProtocol/vkx-ucan-bridge/actions/workflows/ci.yml/badge.svg)](https://github.com/VkxProtocol/vkx-ucan-bridge/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Research toward letting a wallet owner give an AI agent a narrow, expiring and revocable permission
to spend, without handing over a private key or an unlimited token approval.

> **Status: pre-funding research.** VKX Technologies LTDA is preparing an application to the Filecoin
> Public Goods Funding R&D program. The application has **not** been submitted, approved or funded.
> The code is experimental, unaudited and not published to npm. Do not use it with real assets.

## The problem

Agents that act for a user usually receive a private key or a broad approval. Both give far more
power than the task needs. [UCAN](https://github.com/ucan-wg/spec) already describes scoped, delegable
and revocable permissions, but three gaps keep it away from mainstream wallets:

1. EVM wallets and passkeys cannot sign a UCAN in a standard way. Varsig v1.0.1 has no code for
   EIP-712 or WebAuthn.
2. UCAN 1.0 refers to receipts but has no finished receipt specification, so what an agent did cannot
   be audited in a standard way.
3. JavaScript, Rust and Go implementations disagree on details, and share few test vectors.

These are the subject of
[RFP 3: Bridging UCAN to Mainstream Web3, On-Chain Execution and AI Agents](https://www.filpgf.io/rnd/).

## What works today

| Area                                                                                                                    | Status                                                                             |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| UCAN 1.0 envelope, `did:key`, Ed25519, P-256 and secp256k1 signatures                                                   | Prototype, tested                                                                  |
| Proof-chain validation: issuer, audience, subject, time, command, policy                                                | Prototype, tested                                                                  |
| Replay and revocation interfaces                                                                                        | Interface, with in-memory reference for replay                                     |
| Cumulative spending limit across a delegation chain                                                                     | Prototype of a **non-standard** convention                                         |
| Deterministic test vectors                                                                                              | 29 vectors, reproducible in CI                                                     |
| Cross-check with [iso-ucan](https://github.com/hugomrdias/iso-repo) 3.0.0                                               | Runs in CI, one known difference                                                   |
| EIP-712 varsig, WebAuthn, receipts                                                                                      | **Not implemented.** Design notes only                                             |
| Filecoin Pay                                                                                                            | **Not integrated.** No transaction has been made                                   |
| Go and Rust runners for [go-ucan](https://github.com/ucan-wg/go-ucan) and [rs-ucan](https://github.com/ucan-wg/rs-ucan) | Run in CI. Neither decodes 1.0.0 invocations yet, so they record known differences |

The prototype passes every UCAN 1.0.0 fixture published in `ucan-wg/spec` at the
[pinned commit](docs/upstream-references.md). That covers those fixtures only. It is not a claim of full
UCAN compatibility, and nobody upstream has reviewed or endorsed this work.

## How authorization flows

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Wallet owner
    participant Agent as AI agent
    participant Service as Executor service
    participant State as Revocation, replay and spending state
    participant Pay as Filecoin Pay (planned, M4)

    Owner->>Agent: Signed delegation (command, policy, budget, expiry)
    Agent->>Service: Signed invocation + proof chain
    Service->>Service: Check encoding, signatures, audience, time, command, policy
    Service->>State: Any delegation revoked?
    Service->>State: Record invocation CID (atomic)
    Service->>State: Reserve amount in every budget (atomic)
    alt every check passes
        Service-->>Pay: Execute within the on-chain allowance
        Service-->>Agent: Signed receipt (planned, M3)
    else anything fails or is unknown
        Service->>Agent: Refuse
    end
```

Steps 1 to 6 exist in the prototype, with in-memory state. Details are in [docs/architecture.md](docs/architecture.md).

## Try it

Requires Node.js 22.18 or newer.

```bash
git clone https://github.com/VkxProtocol/vkx-ucan-bridge.git
cd vkx-ucan-bridge
npm ci
npm test
npm run example
```

The example is a local simulation. It uses no network and moves no asset:

```text
agent pays 5 TEST                        settled
the same invocation is sent again        refused: REPLAYED
agent tries 6 TEST in one payment        refused: POLICY_VIOLATION
agent tries another recipient            refused: POLICY_VIOLATION
agent pays 4 TEST (9 of 10 used)         settled
agent tries 2 TEST (would reach 11)      refused: SPENDING_LIMIT_EXCEEDED
agent tries after the 7 days             refused: EXPIRED
agent tries after revocation             refused: REVOKED
```

Other commands: `npm run typecheck`, `npm run lint`, `npm run vectors:check`, `npm run audit:deps`,
`npm run build`.

## Where things are

| Path                                                                                                                                    | Content                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [packages/core](packages/core/src)                                                                                                      | The working prototype                                                   |
| [packages/eip712](packages/eip712), [webauthn](packages/webauthn), [receipts](packages/receipts), [filecoin-pay](packages/filecoin-pay) | Placeholders that state what is planned                                 |
| [interoperability](interoperability)                                                                                                    | Test vectors, upstream fixtures, and the JavaScript, Go and Rust checks |
| [examples/agent-delegation](examples/agent-delegation)                                                                                  | The simulation above                                                    |
| [docs/specification-gap-analysis.md](docs/specification-gap-analysis.md)                                                                | Gaps and disagreements found, with evidence                             |
| [docs/threat-model.md](docs/threat-model.md)                                                                                            | Threats, what covers them and what does not                             |
| [grants/filecoin](grants/filecoin)                                                                                                      | Draft proposal, milestones, budget and acceptance criteria              |

## Security

Every check fails closed: missing proofs, unknown fields, unsupported keys and unavailable revocation
status all lead to refusal. The in-memory stores work for one process only and lose their data on
restart. Read the [threat model](docs/threat-model.md) before building on this, and report
vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Plan and contributing

The [roadmap](ROADMAP.md) lists four proposed milestones over five months. Contributions, and
especially reports of implementations that disagree, are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## License and attribution

Apache-2.0, see [LICENSE](LICENSE). Files in `interoperability/upstream-fixtures` belong to the UCAN
Working Group and keep [their own terms](interoperability/upstream-fixtures/README.md).

Developed by [VKX Technologies LTDA](https://vkxtech.com.br). Technical lead: Felipe Roberto Cardoso da
Silva. Contact: contato@vkxtech.com.br.

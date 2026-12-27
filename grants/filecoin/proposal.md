# Draft proposal: VKX UCAN Bridge

> **Draft for review. Not submitted, not approved, not funded.** All milestones are proposals.

|                   |                                                                           |
| ----------------- | ------------------------------------------------------------------------- |
| Program           | [Filecoin Public Goods Funding, R&D](https://www.filpgf.io/rnd/)          |
| RFP               | RFP 3: Bridging UCAN to Mainstream Web3, On-Chain Execution and AI Agents |
| Applicant         | VKX Technologies LTDA, <https://vkxtech.com.br>                           |
| Technical lead    | Felipe Roberto Cardoso da Silva                                           |
| Contact           | contato@vkxtech.com.br                                                    |
| Funding requested | 54,000 USDC                                                               |
| Duration          | 5 months                                                                  |
| License           | Apache-2.0, fully open source                                             |

## Summary

We propose to make UCAN usable from the wallets people already have, so that an owner can give an AI agent
a small, expiring and revocable permission to pay on Filecoin. The work covers signing with EIP-712 and
passkeys, a receipt proposal, shared test vectors for JavaScript, Rust and Go, and a demonstration with
Filecoin Pay on the Calibration testnet.

## Why it is needed

An owner who wants an agent to pay for storage today must share a key or approve a broad allowance.
UCAN describes the narrower permission, but a mainstream wallet cannot sign one in a standard,
readable form, and there is no finished way to record what the agent did. Implementations also disagree.
Our [gap analysis](../../docs/specification-gap-analysis.md) found, for example, that a delegation chain
ordered as the specification requires does not match what the Go library expects.

## What we would deliver

1. An EIP-712 varsig codec and typed-data schemas for delegations and invocations.
2. WebAuthn signature support for the same tokens.
3. A UCAN receipt specification proposal, written with the working group.
4. At least 60 deterministic vectors, run against JavaScript, Rust and Go libraries.
5. Upstream contributions: specification text, vectors and defect reports.
6. A demonstration on Calibration with a bounded USDFC authorization and a verifiable receipt.
7. A threat model, an independent security review and documentation.

Dates and payments are in [milestones.md](milestones.md) and [budget.md](budget.md). Completion is judged by
[acceptance-criteria.md](acceptance-criteria.md).

## What exists already

A research prototype, written for this project before any funding, validates UCAN 1.0 delegations and
invocations. It passes the UCAN 1.0.0 fixtures at the revision listed in
[upstream-references.md](../../docs/upstream-references.md) and is compared with iso-ucan in CI. Go and
Rust runners record where go-ucan and rs-ucan differ from the specification. EIP-712, WebAuthn, receipts and
Filecoin Pay are not implemented.

## Working with others

Several people are discussing the same questions in the varsig repository. We would build on those threads
and existing drafts instead of publishing a rival format, and give our vectors to whichever suite the
maintainers choose. Acceptance of a specification change is their decision, so no payment should depend
on it. The criteria ask for a public, reviewable contribution.

## Risks

| Risk                                          | Response                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------- |
| Upstream does not agree on a format in time   | Keep the codec behind an experimental marker, publish vectors and arguments       |
| Another team delivers part of the scope first | Adopt their result, test it, and redirect the effort with the program's agreement |
| Wallets display typed data differently        | Test named wallets and publish the results                                        |
| Filecoin Pay or the testnet changes           | Pin versions, keep the integration in one package                                 |
| Security defects                              | Fail closed, review before the final milestone, private reporting                 |

## Out of scope

A production wallet or agent framework, new signature schemes, on-chain UCAN verification, and on-chain
storage of UCANs or receipts.

## Independence

This repository contains only new work made for it and open-source dependencies. It includes no code, data
or configuration from other VKX products.

## To complete before submission

The application form asks for information this draft does not contain:

- [ ] Team members, roles and verifiable experience
- [ ] Prior funding from Protocol Labs or Filecoin programs, if any
- [ ] Which 2026 network objectives the project supports, with evidence
- [ ] A credible path to use after the grant, including any interested user
- [ ] Cost breakdown and a quote for the independent review, see [budget.md](budget.md)
- [ ] Contact handles and the Karma profile

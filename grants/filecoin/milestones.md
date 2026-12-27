# Proposed milestones

> All milestones are **proposed**. None is funded, started or completed. Months count from approval.

## M1. Technical research and architecture

**12,000 USDC, month 1**

- Specification analysis, with Go and Rust findings reproduced by execution
- Architecture and threat model, revised after public feedback
- Baseline tests for delegation and invocation
- Technical designs for the EIP-712, WebAuthn and receipt work, shared with upstream

## M2. EIP-712 and WebAuthn

**14,000 USDC, month 2**

- EIP-712 signature codec and typed-data schemas
- Passkey support
- Security tests and documentation

## M3. Receipts and cross-language interoperability

**14,000 USDC, months 3 and 4**

- Receipt specification proposal and reference implementation
- At least 60 deterministic vectors in total
- JavaScript, Rust and Go validation in CI
- Upstream contributions

## M4. Filecoin Pay reference implementation

**14,000 USDC, month 5**

- Demonstration on the Calibration testnet with bounded USDFC authorization
- Receipts that refer to the testnet transactions
- Independent security review
- Final documentation

**Total: 54,000 USDC over 5 months.** See [acceptance-criteria.md](acceptance-criteria.md).

The prototype already in this repository was made before funding. It gives M1 a starting point and is not
presented as completed milestone work.

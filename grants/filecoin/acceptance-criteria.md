# Proposed acceptance criteria

> Proposed for discussion with the program. No criterion has been assessed.

A reviewer should be able to check each item from a public link and a clean checkout.

## M1

- [ ] Every Go and Rust item in the gap analysis is marked executed, corrected or withdrawn
- [ ] Findings that are confirmed and new are reported upstream, with links
- [ ] Designs for EIP-712, WebAuthn and receipts are published and open to comment
- [ ] The threat model names a test or a planned test for every threat
- [ ] CI passes on the tagged commit

## M2

- [ ] A delegation and an invocation can be signed as EIP-712 typed data and verified
- [ ] The typed data is rebuilt from the UCAN, and altered text is rejected
- [ ] A passkey can sign the same tokens, with origin, relying party, challenge and flags checked
- [ ] Vectors cover wrong domain, wrong origin, wrong challenge, high S and changed headers
- [ ] At least two wallets and one platform authenticator are tested, with versions listed
- [ ] Any code point not registered upstream is clearly marked as provisional

## M3

- [ ] A receipt proposal is public in an upstream pull request or discussion
- [ ] Receipts bind the invocation, the outcome and the executor, and forged ones are rejected
- [ ] At least 60 deterministic vectors are published
- [ ] JavaScript, Rust and Go runners execute them in CI, with every difference listed
- [ ] The upstream contributions are linked. Merging is the maintainers' decision and is not required

## M4

- [ ] An agent makes a bounded USDFC payment through Filecoin Pay on Calibration, with a public transaction
- [ ] Attempts that exceed the amount, the total, the time or the recipient are refused before any transaction
- [ ] Revocation stops a later invocation
- [ ] A third party can check the receipt against the transaction with published instructions
- [ ] An independent review is published, with fixes or reasons for every finding
- [ ] The demonstration can be repeated from the documentation

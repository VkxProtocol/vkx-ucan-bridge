# Security policy

This is an experimental prototype. It has had no independent security review and has no released
version. Do not use it to protect real assets.

## Reporting a vulnerability

Please report privately, not in a public issue:

- [GitHub private vulnerability report](https://github.com/VkxProtocol/vkx-ucan-bridge/security/advisories/new), or
- email contato@vkxtech.com.br with the subject "vkx-ucan-bridge security".

Include the commit, the steps to reproduce and the impact you expect. Use throwaway keys only. There is
no bug bounty. If the problem is in a specification or in another UCAN implementation, please tell its
maintainers too. We will help with that if you ask.

## Rules for this repository

- Only public test keys may be committed. They are derived from constant seeds and must never hold value.
- Mainnet keys, customer data and production settings must never be used here.
- Cryptography comes from [noble-curves](https://github.com/paulmillr/noble-curves). No primitive is
  implemented in this repository.

Known limitations are listed in the [threat model](docs/threat-model.md).

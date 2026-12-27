# Upstream references

Checked on 2026-12-27. "Used" means the code here depends on it or is tested against it. "Read" means it
was only studied.

## Specifications

| Specification                                                           | Version                        | Pinned revision                                                                                       | Use                    |
| ----------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------- | ---------------------- |
| [UCAN](https://github.com/ucan-wg/spec)                                 | 1.0.0                          | [`8072f3f`](https://github.com/ucan-wg/spec/tree/8072f3f23f451eaa1271269fe763aebcf294f4db)            | Used, with fixtures    |
| [UCAN Delegation](https://github.com/ucan-wg/delegation)                | 1.0.0                          | [`1cb32db`](https://github.com/ucan-wg/delegation/tree/1cb32dbc9d4d15a23bf9844a02515d760b81e816)      | Used                   |
| [UCAN Invocation](https://github.com/ucan-wg/invocation)                | 1.0.0                          | [`0f4c113`](https://github.com/ucan-wg/invocation/tree/0f4c11325af6aca298b565cc19e90009d10e0197)      | Used                   |
| [UCAN Revocation](https://github.com/ucan-wg/revocation)                | See item E3                    | [`1235679`](https://github.com/ucan-wg/revocation/tree/1235679bef2d74b7be46a6295e40184936247649)      | Interface only         |
| [UCAN Receipt](https://github.com/ucan-wg/receipt)                      | Draft, see item G3             | [`f28f682`](https://github.com/ucan-wg/receipt/tree/f28f682bcb484cb515785b2a268d8a5b4cfc2b58)         | Read                   |
| [Varsig](https://github.com/ChainAgnostic/varsig)                       | 1.0.1                          | [`bd561db`](https://github.com/ChainAgnostic/varsig/tree/bd561db70df2d24b38ba54c87c69b57f1788620f)    | Used, three algorithms |
| [Multicodec table](https://github.com/multiformats/multicodec)          |                                | [`7802875`](https://github.com/multiformats/multicodec/tree/78028759a26d0650fe20e7a7963f6e712b426f9e) | Used                   |
| [EIP-712](https://eips.ethereum.org/EIPS/eip-712)                       | Final                          |                                                                                                       | Read                   |
| [WebAuthn Level 3](https://www.w3.org/TR/2026/REC-webauthn-3-20260825/) | W3C Recommendation, 2026-08-25 |                                                                                                       | Read                   |

## UCAN and varsig implementations

| Implementation                                                                                                     | Language   | Version studied                                                                                                  | License           | Use                         |
| ------------------------------------------------------------------------------------------------------------------ | ---------- | ---------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------- |
| [iso-ucan](https://github.com/hugomrdias/iso-repo/tree/9508526b2d34c4e8b9875421362a919bed83ec2f/packages/iso-ucan) | JavaScript | npm 3.0.0                                                                                                        | MIT               | Executed in CI              |
| [go-ucan](https://github.com/ucan-wg/go-ucan)                                                                      | Go         | [`46ec5c6`](https://github.com/ucan-wg/go-ucan/tree/46ec5c698dec427af6823ee9337b203163538299) (latest tag 1.2.0) | Apache-2.0 or MIT | Read                        |
| [go-varsig](https://github.com/ucan-wg/go-varsig)                                                                  | Go         | [`4ead2f6`](https://github.com/ucan-wg/go-varsig/tree/4ead2f6ee1dca1a73d8529b28b2806a486e02aa9) (1.1.0)          | Apache-2.0 or MIT | Read                        |
| [rs-ucan](https://github.com/ucan-wg/rs-ucan), with its `varsig` crate                                             | Rust       | [`59ff9b9`](https://github.com/ucan-wg/rs-ucan/tree/59ff9b9c8479b41072688d36709eb762ac9d8ecd)                    | Apache-2.0        | Read                        |
| [ts-ucan](https://github.com/ucan-wg/ts-ucan)                                                                      | TypeScript | [`bf35b41`](https://github.com/ucan-wg/ts-ucan/tree/bf35b419fe3c6360e2fde32c00b8de06bca6d6b4)                    | Apache-2.0        | Not used, predates UCAN 1.0 |

A text search of go-ucan, go-varsig, rs-ucan, iso-ucan and iso-signatures at these revisions found no
mention of EIP-712 or WebAuthn. go-varsig, iso-ucan and iso-signatures do support EIP-191.

## Runtime dependencies

| Package          | Version | License           |
| ---------------- | ------- | ----------------- |
| `@ipld/dag-cbor` | 11.0.0  | Apache-2.0 or MIT |
| `multiformats`   | 14.0.8  | Apache-2.0 or MIT |
| `@noble/curves`  | 2.5.2   | MIT               |

All are compatible with distributing this project under Apache-2.0. Development tools bring in a few
MPL-2.0 packages. They are not distributed with this project.

## Filecoin Pay

| Reference                                                                                                | Version                                                                                             |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [Filecoin Onchain Cloud documentation](https://docs.filecoin.cloud/core-concepts/filecoin-pay-overview/) | Page dated 2026-12-18                                                                               |
| [filecoin-pay contracts](https://github.com/FilOzone/filecoin-pay)                                       | [`70aa28a`](https://github.com/FilOzone/filecoin-pay/tree/70aa28a605c956380ff188c41c1111e8a0c50c64) |
| [synapse-sdk](https://github.com/FilOzone/synapse-sdk)                                                   | `@filoz/synapse-core` 0.13.5, `@filoz/synapse-sdk` 3.3.2                                            |

## Related work

Other teams are publicly working on the same questions. We intend to compare results with them and to
support one shared upstream answer, not a competing format.

- [varsig #25](https://github.com/ChainAgnostic/varsig/issues/25), [#26](https://github.com/ChainAgnostic/varsig/issues/26),
  [#27](https://github.com/ChainAgnostic/varsig/issues/27) and [#28](https://github.com/ChainAgnostic/varsig/issues/28):
  open questions about an EIP-712 varsig.
- [varsig PR #13](https://github.com/ChainAgnostic/varsig/pull/13): EIP-712 and JWS test vectors, open since 2024.
- [varsig PR #11](https://github.com/ChainAgnostic/varsig/pull/11): a WebAuthn varsig layout, open since 2023.
- [varsig #20](https://github.com/ChainAgnostic/varsig/issues/20): shared varsig test vectors.
- [receipt PR #1](https://github.com/ucan-wg/receipt/pull/1): receipts expressed as invocations.
- [minikwave/ucan-receipt-loop](https://github.com/minikwave/ucan-receipt-loop) and
  [Veridex-Protocol/ucan](https://github.com/Veridex-Protocol/ucan): experimental projects on the same RFP topics.

# Specification gap analysis

First pass, 2026-12-27, against the revisions in [upstream-references.md](upstream-references.md). Each
item says how it was established:

- **Executed**: reproduced by a test in this repository.
- **Read**: found by reading the specification or source. It still needs a reproduction.

None of these items has been confirmed by the upstream maintainers unless a link says so.

## Missing pieces

### G1. Varsig cannot describe an EIP-712 signature (read)

The [payload encoding table](https://github.com/ChainAgnostic/varsig/blob/bd561db70df2d24b38ba54c87c69b57f1788620f/README.md#payload-encoding)
lists EIP-191 but not EIP-712. Four questions are open upstream: the
[domain](https://github.com/ChainAgnostic/varsig/issues/25), the
[verifying contract](https://github.com/ChainAgnostic/varsig/issues/26), the
[code point](https://github.com/ChainAgnostic/varsig/issues/27) and whether the digest
[commits to the header](https://github.com/ChainAgnostic/varsig/issues/28).

A further question is how to show a policy. EIP-712 types are fixed, while a UCAN policy is a tree of any
shape. Text rendered for the wallet must be recomputed by the verifier from the signed payload.
Otherwise the owner could read one thing and sign another.

### G2. Varsig cannot describe a WebAuthn assertion (read)

An authenticator signs `authenticatorData || SHA-256(clientDataJSON)`, not the UCAN bytes. The payload
is bound only through the challenge. A verifier therefore needs both extra values, and nothing says
where a UCAN envelope carries them. [PR #11](https://github.com/ChainAgnostic/varsig/pull/11) proposed a
layout before varsig v1.

ES256 assertions are also [DER encoded](https://www.w3.org/TR/2026/REC-webauthn-3-20260825/#sctn-signature-attestation-types),
while varsig requires fixed-length `r || s` with low S. A client must convert them.

### G3. No finished receipt specification (read)

Invocation 1.0.0 has a [`cause`](https://github.com/ucan-wg/invocation/blob/0f4c11325af6aca298b565cc19e90009d10e0197/README.md#cause)
field that links to a receipt, but does not define one. The main branch of `ucan-wg/receipt` holds an
older invocation text, version 0.1.1. A redesign has been open in
[PR #1](https://github.com/ucan-wg/receipt/pull/1) since April 2024.

### G4. Cumulative limits cannot be expressed (read)

Policies are evaluated against one invocation, so `["<=", ".amount", 10]` allows any number of payments
of 10. A total needs state held by the executor and an agreed way to sign the ceiling. The convention
tried here is described in [architecture.md](architecture.md#cumulative-spending).

### G5. Token amounts do not fit in portable integers (read)

go-ucan [refuses integers outside 53 bits](https://github.com/ucan-wg/go-ucan/blob/46ec5c698dec427af6823ee9337b203163538299/pkg/policy/limits/int.go)
in arguments and policies. USDFC on Calibration reports 18 decimals, so the largest such amount in base
units is about 0.009 USDFC. A profile must define a coarser unit or another encoding.

## Implementations that disagree

### D1. Order of the proof list (read, known upstream)

The invocation specification lists proofs
[starting from the root](https://github.com/ucan-wg/invocation/blob/0f4c11325af6aca298b565cc19e90009d10e0197/README.md#proofs).
go-ucan requires them
[from the leaf to the root](https://github.com/ucan-wg/go-ucan/blob/46ec5c698dec427af6823ee9337b203163538299/token/invocation/invocation.go#L62-L63).
A chain of two or more delegations cannot satisfy both. The maintainers discussed the order in
[go-ucan #116](https://github.com/ucan-wg/go-ucan/pull/116). iso-ucan and this prototype follow the
specification (vector `invalid-012`).

### D2. Self-issued invocations (read, known upstream)

The upstream fixture `self signed` is valid with no proof. go-ucan
[requires at least one](https://github.com/ucan-wg/go-ucan/blob/46ec5c698dec427af6823ee9337b203163538299/token/invocation/proof.go#L54-L57).
This was raised in the same pull request.

### D3. ES256 header in the Rust `varsig` crate (read)

rs-ucan writes ES256 as
[`0x1201, 0x15`](https://github.com/ucan-wg/rs-ucan/blob/59ff9b9c8479b41072688d36709eb762ac9d8ecd/varsig/src/signature/ecdsa.rs#L60).
In the multicodec table these are P-384 and SHA3-384. go-varsig, iso-ucan and this prototype use
`0x1200, 0x12`, which are P-256 and SHA2-256. A P-256 token from one side would be rejected by the other.

### D4. Missing map keys in a policy (executed for JavaScript, read for Go)

The delegation specification says that an unresolved selector makes a statement false, and also that a
missing map key
[selects `null`](https://github.com/ucan-wg/delegation/blob/1cb32dbc9d4d15a23bf9844a02515d760b81e816/README.md#validation).
So `["!=", ".memo", "blocked"]` with no `memo` is true in iso-ucan and here (vector `contested-003`).
go-ucan [treats the key as unresolved](https://github.com/ucan-wg/go-ucan/blob/46ec5c698dec427af6823ee9337b203163538299/pkg/policy/selector/selector.go#L150),
which makes the statement fail. The same delegation can allow an action in one service and forbid it in
another.

### D5. Powerline with a broader command (executed)

The delegation specification draws a [valid chain](https://github.com/ucan-wg/delegation/blob/1cb32dbc9d4d15a23bf9844a02515d760b81e816/README.md#powerline)
in which `/msg/send` is followed by a powerline for `/`. The core specification says each delegation must
[restate or attenuate](https://github.com/ucan-wg/spec/blob/8072f3f23f451eaa1271269fe763aebcf294f4db/README.md#attenuation).
iso-ucan 3.0.0 rejects the chain and this prototype accepts it (vector `contested-001`). Accepting does
not widen authority here, because the invocation is checked against every delegation.

## Text to correct

### E1. `aud` equal to `sub` (executed)

The invocation specification says `aud`
[MUST be omitted](https://github.com/ucan-wg/invocation/blob/0f4c11325af6aca298b565cc19e90009d10e0197/README.md#invocation-payload)
when it equals `sub`. Its own examples include both with the same value. iso-ucan and this prototype
reject such a token (vector `contested-002`).

### E2. ES256K figure in varsig (read)

The [ES256K example](https://github.com/ChainAgnostic/varsig/blob/bd561db70df2d24b38ba54c87c69b57f1788620f/README.md#format)
is labelled secp256r1 and Keccak-256. ES256K is secp256k1 with SHA-256.

### E3. Revocation still uses release-candidate names (read)

The revocation specification writes `can: "ucan/revoke"`, `do` and the tag `ucan/i/1.0.0-rc.1`. Invocation
1.0.0 uses `cmd` and `ucan/inv@1.0.0`, and the core specification mentions `/ucan/revoke`. Two readers can
produce different revocation tokens.

## Next steps

Reproduce D1 to D4 by running the Go and Rust libraries, then report whatever is confirmed and not yet
known upstream. This is part of milestone M1.

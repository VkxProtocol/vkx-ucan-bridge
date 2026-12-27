# Rust runner

Runs [rs-ucan](https://github.com/ucan-wg/rs-ucan) at the commit pinned in `Cargo.toml` against
[divergence.json](../test-vectors/divergence.json), and confirms that it does not decode the 1.0.0 invocations in
`core.json`. It also checks the ES256 header and which bytes are signed. Requires Rust 1.90 or newer.

```bash
cargo test --locked
```

It covers decoding, the proof chain and policies. It does not test signature verification or time limits. A
failure means that the library changed. Update the
[gap analysis](../../docs/specification-gap-analysis.md) together with the case.

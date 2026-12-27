# Go runner

Runs [go-ucan](https://github.com/ucan-wg/go-ucan) at the commit pinned in `go.mod` against
[divergence.json](../test-vectors/divergence.json), and confirms that it does not decode the 1.0.0 invocations in
`core.json`. Requires Go 1.25 or newer.

```bash
go test ./...
```

A failure means that the library changed. Update the
[gap analysis](../../docs/specification-gap-analysis.md) together with the case.

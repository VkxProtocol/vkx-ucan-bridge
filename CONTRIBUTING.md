# Contributing

Thank you for helping. The most useful contributions at this stage are test vectors, reports of UCAN
implementations that disagree, and corrections to the [gap analysis](docs/specification-gap-analysis.md).

## Before you open a pull request

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run vectors:check
```

`npm run format` fixes formatting. If you change token handling on purpose, run
`npm run vectors:generate` and explain the difference in the pull request.

## Expectations

- Link the specification section, with a commit hash, for any behaviour that follows a specification.
- Say whether a claim about another implementation was executed or read from its source.
- Every new rejection rule needs a test that fails without it.
- When something cannot be verified, the code must refuse.
- Do not implement cryptographic primitives. Use an established library.
- Do not add placeholder tests, and do not document unfinished work as working.
- Do not include code you have no right to publish under Apache-2.0, or any private key, customer data
  or confidential material.

Contributions are accepted under the Apache-2.0 license. Changes to UCAN or varsig themselves belong in
their own repositories. This project follows the [code of conduct](CODE_OF_CONDUCT.md).

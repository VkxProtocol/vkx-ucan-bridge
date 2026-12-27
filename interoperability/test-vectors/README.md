# Test vectors

`core.json` holds 29 experimental vectors for UCAN 1.0 delegations and invocations: 9 valid, 17 invalid and 3
contested. They are not endorsed by the UCAN Working Group. The format is described in
[docs/interoperability.md](../../docs/interoperability.md).

Do not edit the file by hand:

```bash
npm run vectors:generate   # rewrite it
npm run vectors:check      # confirm that it is up to date
```

Every key is a public test key derived from a constant seed. Never use one for anything of value.

`divergence.json` holds 33 cases that record how go-ucan and rs-ucan behave at the pinned commits. They use
the older token formats those libraries read, so they are **not** valid UCAN 1.0.0 tokens. The two commands
above cover this file as well.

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

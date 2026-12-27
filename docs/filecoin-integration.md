# Filecoin integration

**Nothing here is integrated yet.** This page records facts checked on 2026-12-27 and the design to be
tested in milestone M4. No transaction has been sent.

## Checked facts

Filecoin Pay holds a payer's funds and moves them through payment rails. A payer
[approves an operator](https://docs.filecoin.cloud/core-concepts/filecoin-pay-overview/) and gives it
allowances that limit what it may spend or lock.

In `@filoz/synapse-core` 0.13.5 the approval function is:

```text
setOperatorApproval(token, operator, approved, rateAllowance, lockupAllowance, maxLockupPeriod)
```

Calibration testnet, chain ID 314159:

| Contract        | Address                                      | Source                                                                             |
| --------------- | -------------------------------------------- | ---------------------------------------------------------------------------------- |
| USDFC           | `0xb3042734b608a1B16e9e86B374A3f3e389B4cDf0` | [Documentation](https://docs.filecoin.cloud/resources/contracts/) and synapse-core |
| Filecoin Pay v1 | `0x09a0fDc2723fAd1A7b8e3e00eE5DF73841df55a0` | synapse-core 0.13.5                                                                |

A read-only query confirmed the chain ID, that code is deployed at the Filecoin Pay address, and that the
token reports the symbol USDFC and 18 decimals.

## Proposed design

1. The owner deposits test USDFC and approves the demo service as an operator, with small allowances.
2. The owner signs a UCAN that lets the agent request payments: token, recipient, amount per payment, total
   and expiry.
3. The agent sends an invocation. The service validates it and reserves the amount.
4. The service performs a bounded operation in Filecoin Pay and issues a receipt that refers to the
   transaction.

There are two limits. The UCAN limits the agent and is enforced by the service. The operator allowance
limits the service and is enforced by the contract. The allowance should never be larger than what the
owner is willing to lose to a faulty service.

## Open questions

- **Units.** An 18-decimal amount in base units does not fit in 53 bits. One option is millionths of a
  USDFC in the UCAN, converted exactly by multiplying by 10^12.
- **Streams.** A rail pays per epoch, while the budget convention counts single payments. The demo should
  begin with one-time payments.
- **Finality.** When to treat a transaction as settled, and how to recover a reservation whose outcome was
  unknown.
- **Receipt evidence.** Which transaction fields a third party needs to check a receipt independently.

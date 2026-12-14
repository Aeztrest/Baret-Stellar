# Release notes: Stellar protocol 30 upgrade

> Instawards SOW2, Deliverable 1. Branch `feat/sow2`, 2026-12-11.
> What broke when Stellar testnet moved to protocol 30 on 2026-11-05, what we changed, and how it was tested.

## What broke

Protocol 30 added a new kind of ledger close value to the ledger header (`StellarValueType` value 3, `stellarValueSignedMs`; listed in the [`@stellar/stellar-sdk` 17.3.0 / 16.4.0 release notes](https://github.com/stellar/js-stellar-sdk/releases/tag/v16.4.0)). Stellar SDKs released before 2026-10-21 cannot decode it. Any call that reads a ledger header fails with:

```
XDR Read Error: unknown StellarValueType member for value 3
```

We reproduced it against testnet on 2026-12-11 with the SDK versions Baret shipped (`@stellar/stellar-sdk` 15.1.0 in the server, showcase and wallet; 16.0.1 in the extension; 16.2.0 in agent-guard):

| RPC call | SDK 15.1.0 on testnet |
|---|---|
| `getLatestLedger()` | fails |
| `getLedgers()` | fails |
| `simulateTransaction()`, `sendTransaction()`, `getTransaction()` | work |

So only the flows that ask for the latest ledger broke. In Baret those are the flows that compute an expiry ledger:

| Flow | Where | Why it called `getLatestLedger` |
|---|---|---|
| NovaSwap, unlimited-approval scenario | showcase `src/baret/transactions.ts` | approval expiry ledger |
| LaunchPad, approval scenario | showcase `src/baret/transactions.ts` | approval expiry ledger |
| Scrybe / Cortex x402 payment | showcase `src/sites/scrybe/build-x402.ts` | auth entry signature expiry |
| x402 payment from the wallet | extension `src/background/x402/build.ts` | auth entry signature expiry |
| Agent payment under an on-chain limit | agent-guard `src/spend-policy.ts` | auth entry signature expiry |
| Testnet liveness check | server `chain-check` (weekly CI job) | reads the latest ledger |

Flows that do not read a ledger header (for example ClaimHub, which the 2026-11-05 user session used) kept working.

## What changed

- **Every package uses `@stellar/stellar-sdk` ^16.4.1** (server, showcase, wallet, extension, agent-guard; `swig-guard` and `wallet-adapter` peer `^16.4.0`). 16.4.0 is the first 16.x release with the protocol 30 XDR. We chose the 16.x line over 17.x on purpose: 17 rebuilds the whole XDR layer with a different API, and part of that change is silent (it compiles, then behaves differently), which is the wrong risk for the code that decides Safe / Blocked.
- **`@x402/core` and `@x402/stellar` ~2.31.0**, the last release built on SDK ^16.4.1, so the server runs one SDK copy instead of its own plus x402's older bundled one.
- **Node ≥ 22** in CI, on Render and in `engines`, because SDK 16 requires it.
- **One detector fix the upgrade exposed.** SDK 16 decodes an absent optional operation field as `null` instead of `undefined`. The account-takeover detector compared with `undefined`, so every `setOptions` was reported as "master key removed" and "thresholds changed". It now compares with `!= null` (`apps/server/src/risk/detectors/account.ts`). The existing detector tests caught this; no false negative was possible (the error raised alarms, it did not hide them).
- **Type fixes**: operation unions are `OperationRecord` in SDK 16; `Asset.getIssuer()` is `string | undefined`; `authorizeEntry()` needs an explicit network passphrase (the showcase now passes testnet instead of falling back to the SDK default).

Not changed: the deployed mainnet contract, the Soroban contracts' `soroban-sdk` version, and auth entry signing. On testnet protocol 30, SDK 16.4.1 still receives and signs `sorobanCredentialsAddress` entries, and the network accepts them (see the test run below).

## How it was tested

| Check | Result |
|---|---|
| `chain-check` against testnet, SDK 15.1.0 | fails: `XDR Read Error: unknown StellarValueType member for value 3` |
| `chain-check` against testnet, SDK 16.4.1 | passes: MerchantSpendPolicy answers, smart-wallet wasm and USDC contract live (ledger 6184608) |
| Soroban auth flow on testnet, SDK 16.4.1: simulate a SAC `transfer`, sign the address auth entry with `authorizeEntry`, re-simulate, submit, poll | `SUCCESS`, tx [`ad55055e…17af2a567`](https://stellar.expert/explorer/testnet/tx/ad55055e73de0237598d208b992ef364fa1cabe830daeef881054c717af2a567) |
| Unit tests (`pnpm -r test`) | server 184, extension 294, agent-guard 30, wallet 16, swig-guard 19, wallet-adapter 3, ext-protocol 3: all pass |
| `pnpm typecheck`, builds (server, showcase, wallet, agent-guard, extension Chrome + Firefox) | pass |
| CI run on the branch (build, typecheck, lint, all tests) | [run 49335766126](https://github.com/Aeztrest/Baret-Stellar/actions/runs/49335766126), passed |
| `chain-check` against live testnet on protocol 30 (reads the latest ledger, 6248473) | [run 49336248268](https://github.com/Aeztrest/Baret-Stellar/actions/runs/49336248268), passed 2026-12-14 |
| Each showcase demo in a browser with the extension, on testnet | pending: to be recorded by the owner |

The browser run is the last step: until it is recorded, the flows above are fixed by the SDK change and covered by the tests listed, but not yet clicked through end to end.

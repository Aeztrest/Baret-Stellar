# Changelog

## 0.2.0

- **Protocol 30.** Requires `@stellar/stellar-sdk` ^16.4.1, the first 16.x release that reads the protocol 30 ledger header. 0.1.0 accepted older 16.x releases; with one of those installed, `spend-policy` payments on a protocol 30 network fail while computing their signature expiry (`XDR Read Error: unknown StellarValueType member for value 3` from `getLatestLedger`).
- **Hosted mainnet analysis by default.** With `network: "pubnet"` and no server configured, the analyze server is `https://baret-api-mainnet.onrender.com`. `BARET_API_URL`, the `serverUrl` option and `~/.baret/config.json` still override it. Testnet keeps `http://localhost:8080`. New export: `DEFAULT_SERVER_URLS`.
- **Fail-closed, unchanged.** An unreachable server, or one that answers with an error, still means nothing is signed unless `allowOffline` is set.
- **Node ≥ 22**, as `@stellar/stellar-sdk` 16 requires (0.1.0 said ≥ 20).

## 0.1.0

First public release (2026-10-11): `AgentWallet`, the `baret` CLI and the on-chain `spend-policy` client for testnet and mainnet.

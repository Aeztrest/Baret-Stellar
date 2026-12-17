# Changelog

## 0.2.1

Found by walking through the README as a new user (2026-12-16).

- **Hosted testnet analysis by default.** With `network: "testnet"` and no server configured, the analyze server is `https://baret-stellar.onrender.com` (was `http://localhost:8080`, which a newcomer did not have, so the README's first steps ended in `fetch failed`). `BARET_API_URL` still overrides it.
- **Saved settings stay with their network.** A server, API key, Horizon URL or pinned key saved by `baret init` applies only when the run is on the network saved with them.
- **`init` keeps the API key private.** `~/.baret/config.json` is made owner-only even when it already existed with wider permissions, and `init --json` no longer prints the key.
- **Clearer CLI errors.** A rejected API key (401/403) and other HTTP errors are named as such, with the server's message, instead of "analyze server unreachable".
- **`limits`.** A payment the policy refuses surfaces as the wallet's `Error(Auth, InvalidAction)`; `limits pay` now says so in plain words (and explains `Error(Contract, #13)`), and `limits prove` counts it as the refusal it is instead of failing.

## 0.2.0

- **Protocol 30.** Requires `@stellar/stellar-sdk` ^16.4.1, the first 16.x release that reads the protocol 30 ledger header. 0.1.0 accepted older 16.x releases; with one of those installed, `spend-policy` payments on a protocol 30 network fail while computing their signature expiry (`XDR Read Error: unknown StellarValueType member for value 3` from `getLatestLedger`).
- **Hosted mainnet analysis by default.** With `network: "pubnet"` and no server configured, the analyze server is `https://baret-api-mainnet.onrender.com`. `BARET_API_URL`, the `serverUrl` option and `~/.baret/config.json` still override it. Testnet keeps `http://localhost:8080`. New export: `DEFAULT_SERVER_URLS`.
- **Fail-closed, unchanged.** An unreachable server, or one that answers with an error, still means nothing is signed unless `allowOffline` is set.
- **Node ≥ 22**, as `@stellar/stellar-sdk` 16 requires (0.1.0 said ≥ 20).

## 0.1.0

First public release (2026-10-11): `AgentWallet`, the `baret` CLI and the on-chain `spend-policy` client for testnet and mainnet.

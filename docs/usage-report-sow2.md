# Baret usage report, SOW2 (2026-11-10 to 2026-12-23)

Numbers read on 2026-12-23. Each line says where it comes from, so it can be checked.

## Per-key API usage (mainnet server)

Source: `keys.json` on the hosted mainnet server (`https://baret-api-mainnet.onrender.com`), read in the Render shell. Only key names and counts are shown, never keys. Screenshot: [`evidence/d2-per-key-usage-mainnet.png`](./evidence/d2-per-key-usage-mainnet.png).

| Key name | Created | Last used | Requests | `POST /v1/analyze` |
|---|---|---|---|---|
| `mainnet-demo-recording` | 2026-12-16 | 2026-12-16 | 2 | 2 |
| `mainnet-demo-recording` | 2026-12-16 | 2026-12-16 | 2 | 2 |
| `pilot-rehearsal-agent` | 2026-12-16 | 2026-12-16 | 4 | 4 |
| `pilot-readonly` | 2026-12-16 | 2026-12-16 | 3 | 2 |
| `a-identity-trust-mcp` | 2026-12-20 | 2026-12-20 | 5 | 5 |

`a-identity-trust-mcp` is the external A-Identity integration; its mainnet transactions are linked in the [pilot read-out](./pilot/readout.md). The second integration, ArrivalPAY, uses the key `arrivalpay` on the testnet server.

## Agent getting a mainnet verdict

Screen recording (1 min): [`evidence/d2-mainnet-agent-verdict.mp4`](./evidence/d2-mainnet-agent-verdict.mp4). The `baret` CLI from npm asks the mainnet server about two unsigned transactions of an agent account: a 0.5 XLM payment is allowed, and a transaction that adds an attacker signer and removes the agent's own key is blocked (exit code 1). Nothing is signed or submitted.

## npm

Source: `api.npmjs.org`. `@stellar-thorn/agent-guard` was downloaded 553 times from 2026-11-10 to 2026-12-23. 0.2.0 was published on 2026-12-15 and 0.2.1 on 2026-12-18. npm counts include mirrors and CI, so we treat per-key counts as the usage measure.

## Site analytics

Source: Vercel Web Analytics for the showcase (`baret-stellar.vercel.app`), turned on 2026-12-14. Screenshot: [`evidence/d1-analytics-showcase.jpg`](./evidence/d1-analytics-showcase.jpg).

## Browser stores

Baret for Stellar is live on the [Chrome Web Store](https://chromewebstore.google.com/detail/baret-for-stellar/efpbaelnjfblaedokgkfknoibbjdlpnl) and [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/baret-for-stellar/) (0.1.0, testnet).

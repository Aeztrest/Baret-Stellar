# Session 5: developer, 2026-12-22 (inferred)

- Participant: P5, co-founder and CTO of A-Identity (00:00); **A-Identity is the Baret owner's own project and P5 is on that team** (see the read-out). Not a stranger recruited for the pilot.
- Recording: https://youtu.be/oAimbJ78ELw (5:56, Turkish, English subtitles: yes, burned into the video; separate English .srt: `pilot-meric-2026-12-22-en.srt`, machine transcription + translation, not checked word by word)
- Date: not in the file metadata (no `creation_time`). Inferred 2026-12-22: he speaks of 20 December in the past (00:58), and GitHub on screen at 05:51 shows the PR opened "2 days ago" (PR created 2026-12-20 00:33 UTC). Not verified.
- Consent: not on the recording; written consent pending. The consent slide is on screen at [00:04](https://youtu.be/oAimbJ78ELw?t=4) ("read this aloud, then say 'Uygun'"), but the audio over it is his introduction; he never reads it or says "Uygun".
- Setup: self-recorded screen walk-through of a 6-question developer deck, with his own PR, `buy.log` and stellar.expert on screen; integration against the hosted mainnet server (`https://baret-api-mainnet.onrender.com`), plain `fetch`, no Baret package; own machine.

## What they did
- [00:13](https://youtu.be/oAimbJ78ELw?t=13) Added Baret to A-Identity's `trust-mcp` tool: [PR #111](https://github.com/getA-Identity/A-Identity/pull/111), 13 files, 74 tests (00:27). Every Stellar transaction passes a local check, then Baret on the unsigned envelope; not safe or no answer means nothing is sent (00:34–00:56).
- [00:58](https://youtu.be/oAimbJ78ELw?t=58) Real mainnet run on 2026-12-20: 80 XLM in, two payments out, each preceded by "Baret pre-sign check: safe to send." in `buy.log` (01:06).
- [01:21](https://youtu.be/oAimbJ78ELw?t=81) to [04:32](https://youtu.be/oAimbJ78ELw?t=272) Answered Q1–Q5 (limits, 45 XLM, hosted vs own server, pricing, chains).
- [04:32](https://youtu.be/oAimbJ78ELw?t=272) Q6: what worked, four gaps, one confusion.

## Answers by hypothesis

| Hyp. | Question asked | Their words (quote + mm:ss) | Reading |
|---|---|---|---|
| H1 | Q1: How did you limit your agent's spending before this? Any problems? | "I set the limit in several layers" (01:21): user-set budget, max $10 per check, no repeat charge within 24 h, 10-minute stop above 30 checks a minute, plus an on-chain vault with caps, allowlist and freeze (01:23–01:49). "An old version of the tool spent the deposited money by checking the same few targets again and again. The same $16 batch check was bought 3 times." (01:51–02:00) | supports (it went wrong once); he already limits spending in his own code |
| H2 | Not run. | Integrated before the session, not timed, not from the README alone, by a member of the owner's team. He says "I finished in one night without adding a new library" (04:40). | not valid for this participant |
| H3 | Q2: Would you pay about 45 XLM once for an on-chain cap? | "For a long-lived agent wallet, yes, I would pay, because the agent can't exceed an on-chain cap, not even if its key is stolen." (02:07–02:15); "But the wallet in this tool is one-time and lives for a few minutes ... 45 XLM is more than half of that: too expensive for that use." (02:18–02:29); asks for the upkeep (TTL) cost to be stated (02:44) | mixed: yes for long-lived wallets, no for his use |
| H4 | Q3: Would you run the Baret server yourself, or use ours? | "Today I use your server, because there is nothing to set up." (02:50); "If these three are solved, I'll stay on your server. If not, I'll run it myself." (03:25–03:28): audit log readable by every key, keys lost on restart, no uptime promise | supports hosted, conditionally |
| H7 | Q4: ~$0.005 per check or a monthly plan? | "I prefer paying per check." (03:30); "about 1.5 cents per user. At this volume a monthly plan would be wasted." (03:37–03:41); "Automatic payment would be even better." (03:43, x402) | supports per check |
| H8 | Q5: More than one chain? Would one check across chains help? | "Stellar, Algorand, and EVM networks like Arc, Base, Arbitrum and Celo." (04:05); "The same check, with the same answer format and the same rules on every network, would help me a lot." (04:20); "For me the priority is EVM networks and Algorand." (04:28) | supports (but multi-chain is out of SOW2 scope) |
| H9 | Integration in their own project? | [PR #111](https://github.com/getA-Identity/A-Identity/pull/111): **open, not merged** (checked 2026-12-23, `mergedAt: null`). Mainnet txs, both `successful` on Horizon, 2026-12-20: [0e07c837…6fa9](https://stellar.expert/explorer/public/tx/0e07c837bbb92712dd9069361571a65f28126810403d1e517d895dcec1316fa9) (ledger 66088395), [7671d477…e76d](https://stellar.expert/explorer/public/tx/7671d477e9c12647124e053314db7b566ccb78bc2bb7ffa5af7c6ae14993e76d) (ledger 66088404). API key name: `a-identity-trust-mcp`. | supports, with caveats: own-team project, not merged |

## Problems they hit
- "The hardest part was this: understanding which finding stops a transaction and which is only a warning." (04:44–04:46)
- Unknown policy options are ignored without an error: "In a security tool, that means thinking I'm protected when I'm not." (04:52–05:02)
- `KNOWN_MALICIOUS_ADDRESS` never blocks on its own; he wrote that rule himself and asks for a blocking option (05:03–05:13).
- A payment to an account that does not exist came back safe; it would fail on chain (05:15–05:20).
- No way to assert "expected recipient, amount and memo" (05:21–05:27).
- Keys are per server and the docs' examples show testnet; a testnet key does not work on mainnet (05:31–05:36).
- Hosted server: audit log readable by any key holder, keys can be lost on restart, no uptime promise, test server sleeps (03:07–03:23).
- No issue or PR in Baret-Stellar for these yet (not checked further).

## Follow-up
- 2026-12-29: is PR #111 merged; is `a-identity-trust-mcp` still calling `/v1/analyze` (`keys-report`); written consent for publishing.

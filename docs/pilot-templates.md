# Pilot templates (Instawards SOW2, Deliverable 3)

> Copy a template, fill it in, and link every claim to a recording, a commit or a transaction.
> Hypotheses H1–H9 are the ones in the Customer Development Plan submitted on 2026-11-05.
> Report what was said and measured, including misses. Never round up.

## 1. Consent line

Read it at the start of the recording, so the consent is on the recording itself:

> "This session is recorded. The video will be published on YouTube with English subtitles and quoted in a report to the Stellar Türkiye chapter. You can stop at any time, and you can ask us to remove the recording later. Is that OK?"

Turkish, if the session is in Turkish:

> "Bu oturum kaydediliyor. Video İngilizce altyazıyla YouTube'da yayımlanacak ve Stellar Türkiye chapter'ına giden bir raporda alıntılanacak. İstediğin an durdurabilirsin, kaydın sonradan kaldırılmasını da isteyebilirsin. Uygun mu?"

Do not record keys, seeds, passwords or API keys on screen. If one appears, cut it before publishing.

## 2. Session note (one page per session)

```markdown
# Session <n>: <developer | end user>, <YYYY-MM-DD>

- Participant: <first name or alias>, <role>, <how we met them>
- Recording: <YouTube link> (<length>, <language>, English subtitles: yes/no)
- Consent: given on the recording at <mm:ss>
- Setup: <store install | developer-mode install>, <browser>, <own machine yes/no>

## What they did
<3–5 lines, in order. Times as mm:ss links into the video.>

## Answers by hypothesis

| Hyp. | Question asked | Their words (quote + mm:ss) | Reading |
|---|---|---|---|
| H1 | Developers: How do you limit what your agent's key can spend today? Has it ever gone wrong? | | supports / against / unclear |
| H2 | Developers: (timed) integrate from the README alone. Minutes to first verdict: <n>. Did they ask us anything? | | |
| H3 | Developers: Would you pay the one-time smart-wallet setup (~45 XLM on mainnet today) for an on-chain cap? | | |
| H4 | Developers: Would you run your own analysis server, or only use a hosted one? | | |
| H5 | End users: After the Blocked verdict, what did they say the transaction would do, and did they sign? | | |
| H6 | End users: Would you install this from the browser store? From a developer-mode zip? | | |
| H7 | Developers: After a free tier, would you pay ~$0.005 per check or a monthly plan? | | |
| H8 | Developers: Do you build on more than one chain? Does one verdict model across chains matter? | | |
| H9 | Developers: integration in their own project by the end of the period? Link: <commit / tx / API key name> | | |

(Ask only the rows that apply to this participant; leave the others out.)

## Problems they hit
- <bug or confusion, with mm:ss and the issue/PR that fixes it, if any>

## Follow-up
- <date of the one-week follow-up, what to check>
```

## 3. Pilot read-out (one page)

```markdown
# Baret pilot read-out, <period>

Sessions recorded: <n> of 10 committed (<d> developers, <u> end users). Links: <list>.
Developers running Baret in their own project: <n> of 2 committed. Links: <commit / tx per developer>.

## Hypotheses

| Hyp. | Held / did not hold / not enough data | Evidence (links) | What we change |
|---|---|---|---|
| H1 | | | |
| H2 | | | |
| H3 | | | |
| H4 | | | |
| H5 | | | |
| H6 | | | |
| H7 | | | |
| H8 | | | |
| H9 | Guess written before the data: 2 of 5. Result: <n> of <m>. | | |

## What we missed
<Every commitment not met, with the number we actually reached and why.>

## Next phase
<What the evidence says to build next, in one paragraph.>
```

## 4. 30-day usage report

```markdown
# Baret usage, <start> to <end>

Each number is reported on its own; they are not added together.

| Signal | Value | Source | How to read it |
|---|---|---|---|
| Active API keys on the mainnet server | | `keys-report` (screenshot) | One key per pilot developer |
| Keys used in the last 7 / 30 days | | `keys-report` | |
| `POST /v1/analyze` calls, mainnet | | `keys-report` | Per key, not per person |
| Site visitors / page views (showcase) | | analytics dashboard (screenshot) | Cookie-free counts |
| `/install` page views | | analytics | |
| Store installs (Chrome / Firefox) | | store dashboards | Only once the listings are live |
| npm downloads, `@stellar-thorn/agent-guard` | | npmjs.com | Mostly mirrors and scanners; not a user count |
| Developers running Baret in their own project | | links | North-star metric |
```

`keys-report` is `node apps/server/dist/scripts/keys-report.js` on the server (see `DEPLOY.md` §1b).

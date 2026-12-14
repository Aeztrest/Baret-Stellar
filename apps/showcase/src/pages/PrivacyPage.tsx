/**
 * Privacy policy for the Baret browser extension and this site. Linked from
 * the Chrome Web Store and Firefox AMO listings (docs/store-submission.md).
 * Keep it in step with the code: apps/extension/src/background/baret/
 * analyze-client.ts (what is sent), apps/server/src/data/audit-store.ts and
 * apps/server/src/keys/key-store.ts (what the server keeps).
 */

import { BackdropGrid, LandingHeader, LandingFooter } from "../components/LandingChrome";

const UPDATED = "2026-12-14";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <BackdropGrid />
      <LandingHeader cta={{ label: "Install", to: "/install" }} />

      <main className="relative max-w-3xl mx-auto px-5 sm:px-8 pt-36 pb-24">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Last updated {UPDATED}</p>
        <h1 className="mt-4 font-display text-4xl sm:text-5xl font-semibold uppercase tracking-[-0.03em]">Privacy policy</h1>
        <p className="mt-6 text-muted-foreground leading-relaxed">
          This covers the Baret browser extension ("Baret Smart Wallet") and this website. Baret runs on the
          Stellar <b className="text-foreground">testnet</b>: it holds test tokens, not real funds. We do not sell
          data, show ads or track you across sites.
        </p>

        <Section title="What stays on your device">
          <ul className="list-disc pl-5 space-y-2">
            <li>Your secret key, encrypted with your passphrase, in the browser's extension storage. It never leaves your device and is never sent to us.</li>
            <li>Your settings, spending policies, the list of sites you connected, x402 payment limits and your activity history.</li>
          </ul>
          <p className="mt-3">Removing the extension deletes this data. We cannot recover a lost passphrase or key.</p>
        </Section>

        <Section title="What is sent to the Baret analysis server">
          <p>
            Before you sign, the extension sends the transaction to Baret's analysis server so it can simulate it
            and return a verdict (Safe, Caution or Blocked). Each request contains:
          </p>
          <ul className="list-disc pl-5 space-y-2 mt-3">
            <li>the transaction you are about to sign (unsigned; never your key or a signature),</li>
            <li>your wallet's public address (<code>G…</code>), so the verdict can show what changes for you,</li>
            <li>the network (testnet) and your spending policy.</li>
          </ul>
          <p className="mt-3">
            The address of the website that asked for the signature is not sent. Transactions on Stellar are public
            once submitted; the server sees them before that.
          </p>
          <p className="mt-3">
            The server keeps a short in-memory record of recent verdicts (time, network, the verdict, risk codes,
            contract addresses involved and your public address) for abuse detection and aggregate statistics. It
            holds at most the last 10,000 entries and is erased when the server restarts. Server logs record the
            verdict and timings, not the transaction or your address.
          </p>
        </Section>

        <Section title="Other services the extension talks to">
          <p>
            To show balances and send transactions, the extension calls public Stellar infrastructure directly:
            Horizon and Soroban RPC on testnet, and Friendbot to fund new testnet
            accounts. These services see your public address and the transactions you submit, as any Stellar wallet
            would. Their own policies apply.
          </p>
        </Section>

        <Section title="Developer API keys">
          <p>
            If you create an API key for the Baret developer API, we store the name you give it, a SHA-256 hash of
            the key (never the key itself), its creation and last-use time, and request counts per day and per
            endpoint for the last 30 days. We use the counts to see how the API is used and to enforce rate limits.
          </p>
        </Section>

        <Section title="This website">
          <p>
            This site uses no cookies and no advertising trackers. It counts visits with{" "}
            <a className="text-primary underline" href="https://vercel.com/docs/analytics/privacy-policy">Vercel Web Analytics</a>,
            which sets no cookies and records the page path (without its query string), the referring site, and your
            country, browser, operating system and device type. It does not store your IP address or identify you
            across days or sites. We see only aggregate counts.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            Questions or deletion requests: open an issue at{" "}
            <a className="text-primary underline" href="https://github.com/Aeztrest/Baret-Stellar/issues">github.com/Aeztrest/Baret-Stellar</a>.
          </p>
        </Section>
      </main>

      <LandingFooter />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="font-display text-xl font-semibold uppercase tracking-tight">{title}</h2>
      <div className="mt-4 text-muted-foreground leading-relaxed">{children}</div>
    </section>
  );
}

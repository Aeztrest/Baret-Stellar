/**
 * Which API key the extension sends to the analyze server, per network.
 *
 * Testnet: the shared public demo key (the same one the showcase and
 * render.yaml use). Pubnet: the mainnet server has no shared key, so the
 * extension creates its own with `POST /v1/keys` on first use and keeps it in
 * `storage.local`. That key only buys rate-limited analysis; it is not a user
 * secret and grants nothing over the wallet.
 */

import type { StellarNetwork } from "@stellar-thorn/swig-guard";
import { ANALYZE_BASE_URLS, type AnalyzeClientOptions } from "./analyze-client";

export const TESTNET_DEMO_KEY = "dev-key-change-me";
const ISSUE_TIMEOUT_MS = 45_000;

export interface KeySlot {
  read(): Promise<string | null>;
  write(key: string | null): Promise<void>;
}

/** Key options for `analyzeTransaction` on `network`. */
export function analyzeKeyOptions(
  network: StellarNetwork,
  slot: KeySlot,
  baseUrl: string = ANALYZE_BASE_URLS[network],
): Pick<AnalyzeClientOptions, "apiKey" | "onUnauthorized"> {
  if (network === "testnet") return { apiKey: TESTNET_DEMO_KEY };
  return {
    apiKey: () => issuedKey(slot, baseUrl),
    // A server that lost its key store, or a revoked key: drop it so the
    // retry asks for a new one.
    onUnauthorized: () => slot.write(null),
  };
}

let pending: Promise<string | null> | null = null;

async function issuedKey(slot: KeySlot, baseUrl: string): Promise<string | null> {
  const stored = await slot.read();
  if (stored) return stored;
  // Two prompts at once must not mint two keys.
  pending ??= issue(slot, baseUrl).finally(() => {
    pending = null;
  });
  return pending;
}

async function issue(slot: KeySlot, baseUrl: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ISSUE_TIMEOUT_MS);
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/v1/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "baret-extension" }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { key?: unknown };
    if (typeof data.key !== "string" || data.key.length === 0) return null;
    await slot.write(data.key);
    return data.key;
  } catch {
    // No key means the analyze call gets 401 and reports the server as
    // unreachable, which is the honest outcome.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

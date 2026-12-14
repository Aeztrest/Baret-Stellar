/**
 * Baret analyze HTTP client (background-side, Stellar build).
 *
 * Talks to the apps/server `/v1/analyze` endpoint to get a structured
 * verdict on a candidate transaction. Decides everything client-side after.  * including policy enforcement. so the analyze server is one input among
 * many, not the trust boundary.
 */

import type {
  ClientFindingCode,
  GuardPolicy,
  StellarNetwork,
} from "@stellar-thorn/swig-guard";
import type {
  AnalyzeResponse,
  RiskFindingPayload,
} from "@stellar-thorn/ext-protocol";

// Dev builds talk to the local apps/server; packaged (chrome/firefox)
// builds must point at the hosted analyze servers, or every analysis call
// fails with ANALYZE_UNREACHABLE for anyone who isn't running apps/server
// on their own machine. A server is bound to one network (a request for the
// other gets WRONG_NETWORK), so each network has its own host. Keep the
// pubnet host in step with `host_permissions` in manifest.config.ts and with
// DEFAULT_SERVER_URLS in packages/agent-guard.
export const ANALYZE_BASE_URLS: Record<StellarNetwork, string> = import.meta.env.PROD
  ? {
      testnet: "https://baret-stellar.onrender.com",
      pubnet: "https://baret-api-mainnet.onrender.com",
    }
  : { testnet: "http://localhost:8080", pubnet: "http://localhost:8080" };
const DEFAULT_BASE_URL = ANALYZE_BASE_URLS.testnet;
// Render's free plan sleeps after 15 min idle; the first request after that
// answered in about 32 s when measured. Leave room for it instead of giving
// up mid-wake and showing an "unchecked" advisory for a healthy server.
export const ANALYZE_TIMEOUT_MS = 45_000;

const WARM_UP_INTERVAL_MS = 5 * 60_000;
const WARM_UP_TIMEOUT_MS = 60_000;
const lastWarmUpAt = new Map<string, number>();

const trimBase = (base?: string) => (base ?? DEFAULT_BASE_URL).replace(/\/+$/, "");

/**
 * Wakes a sleeping hosted analyzer before the user reaches a sign prompt.
 * Fire and forget: `GET /health` carries no user data and is exempt from rate
 * limiting. Failures are ignored on purpose, because the analyze call reports
 * its own.
 */
export async function warmUpAnalyzer(
  opts: { baseUrl?: string; network?: StellarNetwork } = {},
): Promise<void> {
  const base = trimBase(opts.baseUrl ?? ANALYZE_BASE_URLS[opts.network ?? "testnet"]);
  const now = Date.now();
  if (now - (lastWarmUpAt.get(base) ?? 0) < WARM_UP_INTERVAL_MS) return;
  lastWarmUpAt.set(base, now);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WARM_UP_TIMEOUT_MS);
  try {
    await fetch(`${base}/health`, { signal: controller.signal });
  } catch {
    /* analysis surfaces its own failure */
  } finally {
    clearTimeout(timer);
  }
}

export interface AnalyzeClientOptions {
  baseUrl?: string;
  /** A fixed key, or a lookup run per request (the pubnet key is issued on first use). */
  apiKey?: string | (() => Promise<string | null>);
  /**
   * Called once when the server answers 401; the request is then retried with
   * a fresh `apiKey()` lookup. Lets a revoked or lost issued key be replaced.
   */
  onUnauthorized?: () => Promise<void>;
}

export interface AnalyzeRequest {
  network: StellarNetwork;
  /** Base64 `TransactionEnvelope` XDR. */
  transactionXdr: string;
  /** User's `G…` ed25519 address. */
  userWallet: string;
  policy?: GuardPolicy;
}

interface ServerDecision {
  safe: boolean;
  reasons: string[];
  riskFindings: RiskFindingPayload[];
  estimatedChanges: AnalyzeResponse["estimatedChanges"];
  simulationWarnings: string[];
  meta?: { confidence?: "low" | "medium" | "high" };
}

const SEVERITY_ORDER = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
} as const;

const EMPTY_CHANGES: AnalyzeResponse["estimatedChanges"] = {
  native: [],
  assets: [],
  trustlines: [],
  allowances: [],
};

export async function analyzeTransaction(
  req: AnalyzeRequest,
  opts: AnalyzeClientOptions = {},
): Promise<AnalyzeResponse> {
  const url = `${trimBase(opts.baseUrl ?? ANALYZE_BASE_URLS[req.network])}/v1/analyze`;
  const body = JSON.stringify({
    network: req.network,
    transactionXdr: req.transactionXdr,
    userWallet: req.userWallet,
    policy: req.policy ?? {},
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANALYZE_TIMEOUT_MS);

  const send = async () => {
    const key = typeof opts.apiKey === "function" ? await opts.apiKey() : opts.apiKey;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (key) headers["Authorization"] = `Bearer ${key}`;
    return fetch(url, { method: "POST", headers, body, signal: controller.signal });
  };

  try {
    let res = await send();
    if (res.status === 401 && opts.onUnauthorized) {
      await opts.onUnauthorized();
      res = await send();
    }
    if (!res.ok) {
      return offlineResponse(`Analyze server returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as ServerDecision;
    return normalize(data);
  } catch (err) {
    return offlineResponse(err instanceof Error ? err.message : String(err));
  } finally {
    clearTimeout(timer);
  }
}

function normalize(d: ServerDecision): AnalyzeResponse {
  const findings = d.riskFindings ?? [];
  const top = topSeverity(findings);
  let decision: AnalyzeResponse["decision"];
  if (!d.safe) decision = "block";
  else if (top === "medium" || top === "high" || top === "critical")
    decision = "advisory";
  else decision = "allow";

  return {
    decision,
    safe: d.safe,
    blockingReasons: d.safe ? [] : d.reasons,
    advisoryReasons: d.safe ? d.reasons : [],
    reasons: d.reasons ?? [],
    riskFindings: findings,
    estimatedChanges: d.estimatedChanges ?? EMPTY_CHANGES,
    simulationWarnings: d.simulationWarnings ?? [],
    offline: false,
  };
}

function topSeverity(
  findings: RiskFindingPayload[],
): RiskFindingPayload["severity"] | null {
  let best: RiskFindingPayload["severity"] | null = null;
  let rank = 0;
  for (const f of findings) {
    const r = SEVERITY_ORDER[f.severity] ?? 0;
    if (r > rank) {
      rank = r;
      best = f.severity;
    }
  }
  return best;
}

function offlineResponse(message: string): AnalyzeResponse {
  return {
    decision: "advisory",
    safe: false,
    blockingReasons: [],
    advisoryReasons: [`Could not reach Baret: ${message}`],
    reasons: [`Could not reach Baret: ${message}`],
    riskFindings: [
      {
        code: "ANALYZE_UNREACHABLE" satisfies ClientFindingCode,
        severity: "medium",
        message:
          "Baret's analyze server didn't respond, so this transaction has no check. Retry, or sign only if you trust this dApp.",
      },
    ],
    estimatedChanges: EMPTY_CHANGES,
    simulationWarnings: [],
    offline: true,
  };
}

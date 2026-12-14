import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeTransaction } from "./analyze-client";
import { analyzeKeyOptions, TESTNET_DEMO_KEY, type KeySlot } from "./analyze-key";

const BASE = "https://mainnet-analyzer.test";
const REQ = {
  network: "pubnet" as const,
  transactionXdr: "AAAA",
  userWallet: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
};
const SAFE = { safe: true, reasons: [], riskFindings: [], estimatedChanges: null, simulationWarnings: [] };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function memorySlot(initial: string | null = null): KeySlot & { value: string | null } {
  const slot = {
    value: initial,
    async read() {
      return slot.value;
    },
    async write(key: string | null) {
      slot.value = key;
    },
  };
  return slot;
}

const authOf = (call: unknown[]) =>
  ((call[1] as RequestInit).headers as Record<string, string>)["Authorization"];

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("analyzeKeyOptions", () => {
  it("uses the shared demo key on testnet and never issues one", () => {
    expect(analyzeKeyOptions("testnet", memorySlot())).toEqual({ apiKey: TESTNET_DEMO_KEY });
  });

  it("issues a pubnet key once, stores it, and reuses it", async () => {
    const slot = memorySlot();
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/v1/keys") ? json({ key: "issued-1" }, 201) : json(SAFE),
    );
    const opts = { baseUrl: BASE, ...analyzeKeyOptions("pubnet", slot, BASE) };

    await analyzeTransaction(REQ, opts);
    await analyzeTransaction(REQ, opts);

    const urls = fetchMock.mock.calls.map((c) => c[0]);
    expect(urls.filter((u) => u === `${BASE}/v1/keys`)).toHaveLength(1);
    expect(slot.value).toBe("issued-1");
    expect(authOf(fetchMock.mock.calls.at(-1)!)).toBe("Bearer issued-1");
  });

  it("replaces a key the server no longer accepts", async () => {
    const slot = memorySlot("stale");
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith("/v1/keys")) return json({ key: "fresh" }, 201);
      const auth = (init.headers as Record<string, string>)["Authorization"];
      return auth === "Bearer fresh" ? json(SAFE) : json({ error: "UNAUTHORIZED" }, 401);
    });

    const r = await analyzeTransaction(REQ, { baseUrl: BASE, ...analyzeKeyOptions("pubnet", slot, BASE) });

    expect(r.offline).toBe(false);
    expect(r.decision).toBe("allow");
    expect(slot.value).toBe("fresh");
  });

  it("reports the server as unreachable when no key can be issued", async () => {
    const slot = memorySlot();
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/v1/keys") ? json({ error: "FORBIDDEN" }, 403) : json({ error: "UNAUTHORIZED" }, 401),
    );

    const r = await analyzeTransaction(REQ, { baseUrl: BASE, ...analyzeKeyOptions("pubnet", slot, BASE) });

    expect(r.offline).toBe(true);
    expect(r.safe).toBe(false);
    expect(r.riskFindings[0]?.code).toBe("ANALYZE_UNREACHABLE");
    expect(slot.value).toBeNull();
  });
});

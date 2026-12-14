import { describe, expect, it } from "vitest";
import { DEFAULT_SERVER_URLS, loadConfig, resolvePolicy } from "./config.js";
import { BALANCED_POLICY, STRICT_POLICY } from "@stellar-thorn/swig-guard";

describe("resolvePolicy", () => {
  it("resolves known template ids", () => {
    expect(resolvePolicy("strict")).toEqual(STRICT_POLICY);
    expect(resolvePolicy("balanced")).toEqual(BALANCED_POLICY);
  });

  it("defaults to BALANCED_POLICY when input is undefined", () => {
    expect(resolvePolicy(undefined)).toEqual(BALANCED_POLICY);
  });

  it("parses a JSON policy object string", () => {
    const p = resolvePolicy('{"maxLossPercent": 10}');
    expect(p).toEqual({ maxLossPercent: 10 });
  });

  it("accepts a real GuardPolicy object directly", () => {
    expect(resolvePolicy({ maxLossPercent: 5 })).toEqual({ maxLossPercent: 5 });
  });

  // Regression test: `BARET_POLICY=custom` used to silently resolve to
  // BALANCED_POLICY, which is surprising for an operator who set "custom"
  // expecting to supply their own policy some other way — they'd get a
  // *different*, unexpected policy enforced with no error or warning.
  it('throws a clear error for the literal string "custom" instead of silently substituting BALANCED_POLICY', () => {
    expect(() => resolvePolicy("custom")).toThrow(/Unknown policy "custom"/);
  });

  it("throws for any other unrecognized string", () => {
    expect(() => resolvePolicy("not-a-real-template")).toThrow(/Unknown policy/);
  });

  it("throws a clear error for malformed JSON", () => {
    expect(() => resolvePolicy("{not valid json")).toThrow(/Invalid policy JSON/);
  });
});

describe("loadConfig server URL", () => {
  // A config path that never exists, so the developer's own ~/.baret file
  // cannot leak into the test.
  const opts = (env: NodeJS.ProcessEnv) => ({ env, configPath: "/nonexistent/baret-config.json" });

  it("uses the hosted mainnet server on pubnet when nothing names a server", () => {
    const c = loadConfig({ network: "pubnet" }, opts({}));
    expect(c.serverUrl).toBe(DEFAULT_SERVER_URLS.pubnet);
    expect(c.serverUrl).toMatch(/^https:\/\//);
  });

  it("keeps a local server as the testnet default", () => {
    expect(loadConfig({}, opts({})).serverUrl).toBe("http://localhost:8080");
  });

  it("lets BARET_API_URL override the network default", () => {
    const c = loadConfig({}, opts({ BARET_NETWORK: "pubnet", BARET_API_URL: "https://my-server.example" }));
    expect(c.network).toBe("pubnet");
    expect(c.serverUrl).toBe("https://my-server.example");
  });

  it("lets an explicit serverUrl win over BARET_API_URL", () => {
    const c = loadConfig({ serverUrl: "https://explicit.example" }, opts({ BARET_API_URL: "https://env.example" }));
    expect(c.serverUrl).toBe("https://explicit.example");
  });
});

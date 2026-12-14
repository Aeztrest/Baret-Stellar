import { describe, expect, it } from "vitest";
import {
  Account,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { buildApp } from "../../src/app.js";
import { loadConfig } from "../../src/config/index.js";

// The hosted service runs one deployment per network. /health must say which
// one it is, and a mainnet deployment whose RPC is down must never answer
// with a verdict: clients treat the error as "do not sign" (fail-closed).

const UNREACHABLE = {
  STELLAR_HORIZON_URL: "https://horizon.invalid.example",
  STELLAR_SOROBAN_RPC_URL: "https://soroban.invalid.example",
};

function envFor(network: "testnet" | "pubnet") {
  return {
    ...process.env,
    NODE_ENV: "test",
    STELLAR_NETWORK: network,
    DELTAG_API_KEYS: "network-binding-test-key",
    ...UNREACHABLE,
  };
}

function paymentXdr(passphrase: string): string {
  const src = Keypair.random().publicKey();
  return new TransactionBuilder(new Account(src, "1"), { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
    .setTimeout(60)
    .build()
    .toXDR();
}

describe("network binding", () => {
  for (const network of ["testnet", "pubnet"] as const) {
    it(`/health reports ${network}`, async () => {
      const app = await buildApp(loadConfig(envFor(network)));
      const res = await app.inject({ method: "GET", url: "/health" });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: "ok", network });
      await app.close();
    });
  }

  it("a pubnet server with an unreachable RPC answers an error, never a verdict", async () => {
    const app = await buildApp(loadConfig(envFor("pubnet")));
    const res = await app.inject({
      method: "POST",
      url: "/v1/analyze",
      headers: { authorization: "Bearer network-binding-test-key" },
      payload: { transactionXdr: paymentXdr(Networks.PUBLIC), network: "pubnet" },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(500);
    const body = res.json();
    expect(body.error).toBeDefined();
    expect(body).not.toHaveProperty("decision");
    expect(res.body).not.toMatch(/"safe"/);
    await app.close();
  });
});

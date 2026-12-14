import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { loadConfig, productionAuthProblem } from "../src/config/index.js";

const BASE_ENV = {
  NODE_ENV: "production",
  STELLAR_NETWORK: "pubnet",
  STELLAR_HORIZON_URL: "https://horizon.stellar.org",
  STELLAR_SOROBAN_RPC_URL: "https://rpc.example.invalid",
  DELTAG_API_KEYS: "",
  X402_ENABLED: "false",
};

describe("productionAuthProblem", () => {
  it("refuses a production server with no way to authenticate", () => {
    const config = loadConfig({ ...BASE_ENV, BARET_KEY_ISSUANCE: "closed" });
    expect(productionAuthProblem(config)).toMatch(/Production requires/);
  });

  // The mainnet blueprint (render.yaml baret-api-mainnet) runs on issued keys
  // alone; this used to crash it on boot.
  it("accepts issued keys alone", () => {
    const config = loadConfig({ ...BASE_ENV, BARET_KEY_ISSUANCE: "open" });
    expect(productionAuthProblem(config)).toBeNull();
  });

  it("accepts static keys or x402", () => {
    expect(
      productionAuthProblem(loadConfig({ ...BASE_ENV, BARET_KEY_ISSUANCE: "closed", DELTAG_API_KEYS: "k" })),
    ).toBeNull();
    expect(
      productionAuthProblem(
        loadConfig({
          ...BASE_ENV,
          BARET_KEY_ISSUANCE: "closed",
          X402_ENABLED: "true",
          X402_PAY_TO: Keypair.random().publicKey(),
        }),
      ),
    ).toBeNull();
  });
});

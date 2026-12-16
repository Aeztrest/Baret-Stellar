import { describe, expect, it } from "vitest";
import {
  Account,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { detectX402Findings } from "../../src/risk/detectors/x402.js";
import { collectTxAccounts } from "../../src/simulation/account-keys.js";

const me = Keypair.random().publicKey();
const issuer = Keypair.random().publicKey();

function payment(asset: Asset) {
  return new TransactionBuilder(new Account(me, "1"), {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset, amount: "1" }))
    .setTimeout(60)
    .build();
}

const findingsFor = (asset: Asset, allowedAssets: string[]) => {
  const tx = payment(asset);
  return detectX402Findings({ tx, txAccounts: collectTxAccounts(tx), policy: { allowedAssets } });
};

describe("X402_NON_CANONICAL_ASSET", () => {
  it("names XLM in plain words when native is not allowed", () => {
    const [f] = findingsFor(Asset.native(), ["USDC:" + issuer]);
    expect(f.code).toBe("X402_NON_CANONICAL_ASSET");
    expect(f.message).toBe("Uses XLM, which is not on your policy's list of allowed assets.");
  });

  it("names a classic asset by code with a short issuer", () => {
    const [f] = findingsFor(new Asset("LUMA", issuer), ["native"]);
    expect(f.message).toContain(`LUMA (${issuer.slice(0, 4)}…${issuer.slice(-4)})`);
    expect(f.details).toEqual({ asset: `LUMA:${issuer}` });
  });

  it("says nothing when the asset is allowed", () => {
    expect(findingsFor(Asset.native(), ["native"])).toEqual([]);
  });
});

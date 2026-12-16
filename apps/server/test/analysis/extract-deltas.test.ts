import { describe, expect, it } from "vitest";
import {
  Account,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { extractEstimatedChanges } from "../../src/analysis/extract-deltas.js";
import type { NormalizedSimulation } from "../../src/domain/simulation-normalized.js";

const CONTRACT_ID = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

function scv(value: unknown, type: "symbol" | "address" | "i128"): string {
  return nativeToScVal(value, { type }).toXDR("base64");
}

function minimalTx() {
  const source = Keypair.random().publicKey();
  const account = new Account(source, "1");
  return new TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
    .setTimeout(30)
    .build();
}

function baseSimulation(
  events: NormalizedSimulation["events"],
): NormalizedSimulation {
  return {
    status: "success",
    err: null,
    events,
    accounts: [],
    feeStroops: null,
    authEntries: [],
    hostFnResultsXdr: [],
    preflighted: true,
    minResourceFeeStroops: null,
  };
}

describe("extractEstimatedChanges — Soroban token events", () => {
  // Regression test for the ESM/CJS `require()` bug: `scvAsAddress` used to
  // call `require("@stellar/stellar-sdk")`, which throws `ReferenceError` in
  // this package's real ESM runtime and was silently swallowed, so every
  // transfer/mint/burn/approve event below used to resolve to an empty
  // result no matter what. This test fails loudly if that regresses.

  it("decodes a Soroban `transfer` event into asset balance deltas", () => {
    const from = Keypair.random().publicKey();
    const to = Keypair.random().publicKey();
    const simulation = baseSimulation([
      {
        type: "contract",
        contractId: CONTRACT_ID,
        topicsXdr: [scv("transfer", "symbol"), scv(from, "address"), scv(to, "address")],
        dataXdr: scv(1_000_000n, "i128"),
      },
    ]);

    const result = extractEstimatedChanges(new Map(), simulation, minimalTx(), null);

    const asset = `C:${CONTRACT_ID}`;
    const fromRow = result.assets.find((a) => a.accountId === from && a.asset === asset);
    const toRow = result.assets.find((a) => a.accountId === to && a.asset === asset);
    expect(fromRow?.delta).toBe("-1000000");
    expect(toRow?.delta).toBe("1000000");
  });

  it("decodes a Soroban `mint` event", () => {
    const to = Keypair.random().publicKey();
    const simulation = baseSimulation([
      {
        type: "contract",
        contractId: CONTRACT_ID,
        topicsXdr: [scv("mint", "symbol"), scv(to, "address")],
        dataXdr: scv(500n, "i128"),
      },
    ]);

    const result = extractEstimatedChanges(new Map(), simulation, minimalTx(), null);
    const row = result.assets.find((a) => a.accountId === to);
    expect(row?.delta).toBe("500");
  });

  it("decodes a Soroban `burn` event", () => {
    const from = Keypair.random().publicKey();
    const simulation = baseSimulation([
      {
        type: "contract",
        contractId: CONTRACT_ID,
        topicsXdr: [scv("burn", "symbol"), scv(from, "address")],
        dataXdr: scv(250n, "i128"),
      },
    ]);

    const result = extractEstimatedChanges(new Map(), simulation, minimalTx(), null);
    const row = result.assets.find((a) => a.accountId === from);
    expect(row?.delta).toBe("-250");
  });

  it("decodes a Soroban `approve` event into an allowance grant", () => {
    const owner = Keypair.random().publicKey();
    const spender = Keypair.random().publicKey();
    const simulation = baseSimulation([
      {
        type: "contract",
        contractId: CONTRACT_ID,
        topicsXdr: [scv("approve", "symbol"), scv(owner, "address"), scv(spender, "address")],
        dataXdr: scv(9_999_999_999n, "i128"),
      },
    ]);

    const result = extractEstimatedChanges(new Map(), simulation, minimalTx(), null);
    expect(result.allowances).toHaveLength(1);
    expect(result.allowances[0]).toMatchObject({
      tokenAddress: CONTRACT_ID,
      fromAddress: owner,
      spender,
      amount: "9999999999",
    });
  });
});

// A SAC transfer of XLM (or of a classic asset) has to land on the account's
// classic balance, or `maxLossPercent` compares against a zero pre-balance
// and a drain goes through as safe. Found in the 2026-12-16 pilot rehearsal.
describe("extractEstimatedChanges — Stellar Asset Contract events", () => {
  const holder = Keypair.random().publicKey();
  const thief = Keypair.random().publicKey();
  const issuer = Keypair.random().publicKey();
  const pre = new Map([
    [
      holder,
      {
        accountId: holder,
        exists: true,
        nativeBalance: "10000.0000000",
        balances: [{ assetCode: "USDC", assetIssuer: issuer, balance: "50.0000000" }],
        sequence: "1",
        signers: [],
      } as never,
    ],
  ]);
  const transfer = (asset: string, data: string) =>
    baseSimulation([
      {
        type: "contract",
        contractId: CONTRACT_ID,
        topicsXdr: [
          scv("transfer", "symbol"),
          scv(holder, "address"),
          scv(thief, "address"),
          nativeToScVal(asset, { type: "string" }).toXDR("base64"),
        ],
        dataXdr: data,
      },
    ]);

  it("books a native SAC transfer on the XLM balance", () => {
    const r = extractEstimatedChanges(pre, transfer("native", scv(90_000_000_000n, "i128")), minimalTx(), holder);
    const row = r.native.find((n) => n.accountId === holder);
    expect(row?.preStroops).toBe("100000000000");
    expect(row?.deltaStroops).toBe("-90000000000");
    expect(r.assets.some((a) => a.asset.startsWith("C:"))).toBe(false);
  });

  it("books a classic-asset SAC transfer on the trustline row", () => {
    const r = extractEstimatedChanges(pre, transfer(`USDC:${issuer}`, scv(400_000_000n, "i128")), minimalTx(), holder);
    const row = r.assets.find((a) => a.accountId === holder && a.asset === `USDC:${issuer}`);
    expect(row?.preBalance).toBe("500000000");
    expect(row?.delta).toBe("-400000000");
  });

  it("reads the amount from the CAP-67 map form", () => {
    const data = nativeToScVal(
      { amount: 90_000_000_000n, to_muxed_id: 7n },
      { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } },
    ).toXDR("base64");
    const r = extractEstimatedChanges(pre, transfer("native", data), minimalTx(), holder);
    expect(r.native.find((n) => n.accountId === holder)?.deltaStroops).toBe("-90000000000");
  });
});

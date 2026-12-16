import {
  Address,
  Asset,
  Operation,
  type OperationRecord,
  scValToNative,
  Transaction,
  xdr,
} from "@stellar/stellar-sdk";
import { changeTrustAsset } from "../simulation/account-keys.js";
import type {
  AssetBalanceChange,
  EstimatedChanges,
  NativeBalanceChange,
  SorobanAllowanceChange,
  TrustlineChange,
} from "../domain/estimated-changes.js";
import type {
  NormalizedSimulation,
  SimulationAccountState,
} from "../domain/simulation-normalized.js";
import {
  UNLIMITED_ALLOWANCE_THRESHOLD,
  UNLIMITED_TRUSTLINE_LIMIT,
} from "../risk/detectors/deltas.js";

const STROOPS_PER_UNIT = 10_000_000n; // Stellar uses 7-decimal precision.
const SOROBAN_DECIMALS = 7;

/** O(1) account-state lookup by accountId. */
export function buildPreAccountsMap(
  accounts: SimulationAccountState[],
): Map<string, SimulationAccountState> {
  return new Map(accounts.map((a) => [a.accountId, a]));
}

/**
 * Computes the per-account balance diffs the tx would cause. Stellar's
 * deterministic op model lets us project the post-state from the operations
 * themselves (classic ops) plus the Soroban events the preflight emitted
 * (host-fn ops). The result mirrors `EstimatedChanges` so detectors do not
 * need to know whether a change originated from a classic op or Soroban.
 */
export function extractEstimatedChanges(
  pre: Map<string, SimulationAccountState>,
  simulation: NormalizedSimulation,
  tx: Transaction,
  userWallet: string | null,
): EstimatedChanges {
  const native = new Map<string, NativeBalanceChange>();
  const assets = new Map<string, AssetBalanceChange>();
  const trustlines: TrustlineChange[] = [];
  const allowances: SorobanAllowanceChange[] = [];

  // Seed native + asset baselines for every pre-state account.
  for (const [accountId, state] of pre) {
    native.set(accountId, {
      accountId,
      preStroops: state.exists ? xlmToStroops(state.nativeBalance) : null,
      postStroops: state.exists ? xlmToStroops(state.nativeBalance) : null,
      deltaStroops: "0",
    });
    for (const b of state.balances) {
      const asset = canonicalAssetIdentifier(b.assetCode, b.assetIssuer);
      const key = `${accountId}|${asset}`;
      // Horizon serves balances as decimal strings (e.g. "100.0000000").
      // Downstream math is bigint-only. convert to stroops at the boundary.
      const balanceStroops = decimalToStroops(b.balance).toString();
      assets.set(key, {
        accountId,
        asset,
        assetCode: b.assetCode,
        assetIssuer: b.assetIssuer,
        preBalance: balanceStroops,
        postBalance: balanceStroops,
        delta: "0",
        decimals: SOROBAN_DECIMALS,
      });
    }
  }

  // Tx fee comes out of the tx source.
  applyNative(native, tx.source, -BigInt(tx.fee));

  for (const op of tx.operations) {
    const opSource = op.source ?? tx.source;
    applyClassicOperationEffects(op, opSource, native, assets, trustlines);
  }

  // Soroban transfer / approve events live in `simulation.events` — but
  // public RPC nodes don't reliably return diagnostic events, so a
  // top-level `approve` invocation can silently produce zero events and
  // this analyzer would then see no allowance at all (the exact miss that
  // let an unlimited approve through as "safe"). Decode top-level approve
  // calls directly from the operation body first — that data is always
  // present in the tx itself, no RPC diagnostics required — then layer
  // the event-derived transfer/burn/mint/approve data on top for anything
  // the static pass can't see (nested cross-contract calls).
  for (const op of tx.operations) {
    parseStaticApproveOperation(op, allowances);
  }
  for (const ev of simulation.events) {
    parseSorobanTokenEvent(ev.contractId, ev.topicsXdr, ev.dataXdr, native, assets, allowances);
  }

  // Finalize delta strings.
  for (const change of native.values()) {
    if (change.preStroops != null && change.postStroops != null) {
      change.deltaStroops = (
        BigInt(change.postStroops) - BigInt(change.preStroops)
      ).toString();
    }
  }
  for (const change of assets.values()) {
    change.delta = (
      BigInt(change.postBalance) - BigInt(change.preBalance)
    ).toString();
  }

  // Drop unchanged rows belonging to accounts the user doesn't own (signal/noise).
  const filteredNative = [...native.values()].filter(
    (c) =>
      c.deltaStroops !== "0" ||
      (userWallet != null && c.accountId === userWallet),
  );
  const filteredAssets = [...assets.values()].filter(
    (c) =>
      c.delta !== "0" ||
      (userWallet != null && c.accountId === userWallet),
  );

  return {
    native: filteredNative,
    assets: filteredAssets,
    trustlines,
    allowances,
  };
}

function applyClassicOperationEffects(
  op: OperationRecord,
  opSource: string,
  native: Map<string, NativeBalanceChange>,
  assets: Map<string, AssetBalanceChange>,
  trustlines: TrustlineChange[],
): void {
  switch (op.type) {
    case "payment": {
      const o = op as Operation.Payment;
      const stroops = decimalToStroops(o.amount);
      if (o.asset.isNative()) {
        applyNative(native, opSource, -stroops);
        applyNative(native, o.destination, stroops);
      } else {
        const asset = canonicalAssetFromSdk(o.asset);
        applyAsset(assets, opSource, asset, -stroops, o.asset.getCode(), o.asset.getIssuer() ?? null);
        applyAsset(assets, o.destination, asset, stroops, o.asset.getCode(), o.asset.getIssuer() ?? null);
      }
      break;
    }
    case "createAccount": {
      const o = op as Operation.CreateAccount;
      const stroops = decimalToStroops(o.startingBalance);
      applyNative(native, opSource, -stroops);
      applyNative(native, o.destination, stroops);
      break;
    }
    case "accountMerge": {
      // Native balance flows entirely to destination. sweeping the source.
      const o = op as Operation.AccountMerge;
      const sourcePre =
        native.get(opSource)?.preStroops ?? "0";
      const sweep = BigInt(sourcePre);
      applyNative(native, opSource, -sweep);
      applyNative(native, o.destination, sweep);
      break;
    }
    case "changeTrust": {
      const o = op as Operation.ChangeTrust;
      const line = changeTrustAsset(o);
      if (!line) break;
      const asset = canonicalAssetFromSdk(line);
      const limit = o.limit ?? "0";
      const limitStroops = decimalToStroops(limit).toString();
      trustlines.push({
        kind: "trustline",
        accountId: opSource,
        asset,
        newLimit: limitStroops,
        // The SDK renders a zero limit as "0.0000000", not "0".
        direction: limitStroops === "0" ? "removed" : "added",
        message: `Trustline for ${asset}, limit ${formatUnlimitedAwareAmount(BigInt(limitStroops), UNLIMITED_TRUSTLINE_LIMIT)}`,
      });
      break;
    }
    case "pathPaymentStrictSend": {
      // The exact send amount leaves the source; the network guarantees
      // the destination gets AT LEAST destMin (the actual fill from the
      // order book can be more, but destMin is the only number known
      // without live pricing at analyze time — showing it under-promises
      // rather than over-promises what the signer will receive).
      const o = op as Operation.PathPaymentStrictSend;
      applyPathLeg(native, assets, opSource, o.sendAsset, o.sendAmount, -1n);
      applyPathLeg(native, assets, o.destination, o.destAsset, o.destMin, 1n);
      break;
    }
    case "pathPaymentStrictReceive": {
      // Mirror image: the destination gets exactly destAmount; the source
      // pays AT MOST sendMax. Showing sendMax as the outflow is the
      // conservative (worst-case) read for the signer.
      const o = op as Operation.PathPaymentStrictReceive;
      applyPathLeg(native, assets, opSource, o.sendAsset, o.sendMax, -1n);
      applyPathLeg(native, assets, o.destination, o.destAsset, o.destAmount, 1n);
      break;
    }
    case "clawback": {
      const o = op as Operation.Clawback;
      const stroops = decimalToStroops(o.amount);
      const asset = canonicalAssetFromSdk(o.asset);
      applyAsset(assets, o.from, asset, -stroops, o.asset.getCode(), o.asset.getIssuer() ?? null);
      break;
    }
    default:
      // Other op types do not move balance directly (manageData, setOptions, …)
      break;
  }
}

/**
 * Decodes a top-level Soroban `approve(from, spender, amount,
 * expiration_ledger)` invocation directly from the operation body — the
 * standard SEP-41 token signature. Unlike the event-based path below, this
 * needs nothing from simulation: the args are already in the transaction
 * that's about to be signed.
 */
function parseStaticApproveOperation(
  op: OperationRecord,
  allowances: SorobanAllowanceChange[],
): void {
  if (op.type !== "invokeHostFunction") return;
  const o = op as Operation.InvokeHostFunction;
  if (o.func.switch().name !== "hostFunctionTypeInvokeContract") return;
  const invoke = o.func.invokeContract();
  let fnName: string;
  try {
    fnName = invoke.functionName().toString();
  } catch {
    return;
  }
  if (fnName !== "approve") return;

  const args = invoke.args();
  if (args.length < 4) return;
  let contractId: string;
  let spender: string;
  let amount: bigint;
  let expirationLedger: number | null;
  try {
    contractId = Address.fromScAddress(invoke.contractAddress()).toString();
    spender = scvAsAddress(args[1]) ?? "";
    amount = scvAsBigInt(args[2]) ?? 0n;
    const exp = scValToNative(args[3]);
    expirationLedger = typeof exp === "number" ? exp : Number(exp);
  } catch {
    return;
  }
  if (!spender) return;

  allowances.push({
    kind: "soroban_allowance",
    tokenAddress: contractId,
    fromAddress: op.source ?? "",
    spender,
    amount: amount.toString(),
    expirationLedger,
    message: `Approves ${shortAddr(spender)} to spend ${formatUnlimitedAwareAmount(amount, UNLIMITED_ALLOWANCE_THRESHOLD)}`,
  });
}

/**
 * Decodes a Soroban diagnostic event into either an asset balance delta
 * (`transfer` / `burn` / `mint`) or an allowance grant (`approve`).
 *
 * The event topics are SCV-encoded; we read the function name (topic 0) and
 * the from/to addresses (topics 1/2) and the amount from the data field.
 * Failures here are silent. a malformed event must not poison the rest of
 * the analyze response.
 */
function parseSorobanTokenEvent(
  contractId: string | null,
  topicsXdr: string[],
  dataXdr: string,
  native: Map<string, NativeBalanceChange>,
  assets: Map<string, AssetBalanceChange>,
  allowances: SorobanAllowanceChange[],
): void {
  if (!contractId || topicsXdr.length === 0) return;
  let topics: xdr.ScVal[];
  let data: xdr.ScVal;
  try {
    topics = topicsXdr.map((t) => xdr.ScVal.fromXDR(t, "base64"));
    data = xdr.ScVal.fromXDR(dataXdr, "base64");
  } catch {
    return;
  }

  const fnName = scvAsString(topics[0]);
  if (!fnName) return;

  // A Stellar Asset Contract names its classic asset in the last topic
  // ("native" or "CODE:ISSUER", SEP-11). Book those moves on the classic
  // rows: a SAC transfer of XLM used to land on a separate `C:` row with a
  // zero pre-balance, so `maxLossPercent` never saw the account drained.
  const sacAsset = sep11Asset(topics[topics.length - 1]);
  const move = (account: string, delta: bigint) => {
    if (sacAsset === "native") {
      applyNative(native, account, delta);
    } else if (sacAsset) {
      applyAsset(assets, account, `${sacAsset.code}:${sacAsset.issuer}`, delta, sacAsset.code, sacAsset.issuer);
    } else {
      applyAsset(assets, account, `C:${contractId}`, delta, "", null);
    }
  };
  const amount = eventAmount(data);

  switch (fnName) {
    case "transfer": {
      const from = scvAsAddress(topics[1]);
      const to = scvAsAddress(topics[2]);
      if (!from || !to || amount == null) return;
      move(from, -amount);
      move(to, amount);
      break;
    }
    case "burn": {
      const from = scvAsAddress(topics[1]);
      if (!from || amount == null) return;
      move(from, -amount);
      break;
    }
    case "mint": {
      const to = scvAsAddress(topics[1]);
      if (!to || amount == null) return;
      move(to, amount);
      break;
    }
    case "approve": {
      const from = scvAsAddress(topics[1]);
      const spender = scvAsAddress(topics[2]);
      if (!from || !spender || amount == null) return;
      // Already captured by the static operation-body pass above.
      if (
        allowances.some(
          (a) => a.tokenAddress === contractId && a.spender === spender,
        )
      ) {
        return;
      }
      allowances.push({
        kind: "soroban_allowance",
        tokenAddress: contractId,
        fromAddress: from,
        spender,
        amount: amount.toString(),
        expirationLedger: null,
        message: `Approves ${shortAddr(spender)} to spend ${formatUnlimitedAwareAmount(amount, UNLIMITED_ALLOWANCE_THRESHOLD)}`,
      });
      break;
    }
    default:
      break;
  }
}

/** Shared leg-applier for the two path-payment cases: one native-or-asset amount, one sign. */
function applyPathLeg(
  native: Map<string, NativeBalanceChange>,
  assets: Map<string, AssetBalanceChange>,
  accountId: string,
  asset: Asset,
  amount: string,
  sign: 1n | -1n,
): void {
  const stroops = decimalToStroops(amount) * sign;
  if (asset.isNative()) {
    applyNative(native, accountId, stroops);
  } else {
    applyAsset(assets, accountId, canonicalAssetFromSdk(asset), stroops, asset.getCode(), asset.getIssuer() ?? null);
  }
}

function applyNative(
  native: Map<string, NativeBalanceChange>,
  accountId: string,
  deltaStroops: bigint,
): void {
  const existing = native.get(accountId);
  if (!existing) {
    native.set(accountId, {
      accountId,
      preStroops: null,
      postStroops: deltaStroops.toString(),
      deltaStroops: deltaStroops.toString(),
    });
    return;
  }
  if (existing.postStroops != null) {
    existing.postStroops = (
      BigInt(existing.postStroops) + deltaStroops
    ).toString();
  } else {
    existing.postStroops = deltaStroops.toString();
  }
}

function applyAsset(
  assets: Map<string, AssetBalanceChange>,
  accountId: string,
  asset: string,
  delta: bigint,
  assetCode: string,
  assetIssuer: string | null,
): void {
  const key = `${accountId}|${asset}`;
  const existing = assets.get(key);
  if (!existing) {
    assets.set(key, {
      accountId,
      asset,
      assetCode,
      assetIssuer,
      preBalance: "0",
      postBalance: delta.toString(),
      delta: delta.toString(),
      decimals: SOROBAN_DECIMALS,
    });
    return;
  }
  existing.postBalance = (BigInt(existing.postBalance) + delta).toString();
}

function canonicalAssetIdentifier(
  code: string,
  issuer: string | null,
): string {
  if (!issuer) return "native";
  return `${code}:${issuer}`;
}

function canonicalAssetFromSdk(asset: Asset): string {
  if (asset.isNative()) return "native";
  return `${asset.getCode()}:${asset.getIssuer()}`;
}

function xlmToStroops(decimal: string): string {
  // Horizon returns native balances as decimal strings like "100.0000000".
  // Convert to stroops, preserving precision via bigint math.
  const [whole, frac = ""] = decimal.split(".");
  const fracPadded = (frac + "0000000").slice(0, 7);
  return (BigInt(whole ?? "0") * STROOPS_PER_UNIT + BigInt(fracPadded || "0")).toString();
}

function decimalToStroops(decimal: string): bigint {
  const [whole, frac = ""] = decimal.split(".");
  const fracPadded = (frac + "0000000").slice(0, 7);
  return BigInt(whole ?? "0") * STROOPS_PER_UNIT + BigInt(fracPadded || "0");
}

/**
 * Human phrasing for a raw allowance/trustline amount. The "unlimited"
 * sentinels (int64-max stroops for trustlines, ~i128-max for Soroban
 * allowances) are deliberately huge numbers meant for a machine to
 * compare against, not for a person to read digit-by-digit in a sign
 * prompt.
 */
function shortAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

function formatUnlimitedAwareAmount(raw: bigint, unlimitedAt: bigint): string {
  if (raw >= unlimitedAt) return "unlimited";
  const whole = raw / STROOPS_PER_UNIT;
  const frac = raw % STROOPS_PER_UNIT;
  if (frac === 0n) return whole.toString();
  return `${whole}.${frac.toString().padStart(7, "0").replace(/0+$/, "")}`;
}

/** SEP-11 asset string in a SAC event topic: "native" or "CODE:ISSUER". */
function sep11Asset(
  v: xdr.ScVal | undefined,
): "native" | { code: string; issuer: string } | null {
  const raw = scvAsString(v);
  if (!raw) return null;
  if (raw === "native") return "native";
  const m = /^([A-Za-z0-9]{1,12}):(G[A-Z2-7]{55})$/.exec(raw);
  return m ? { code: m[1]!, issuer: m[2]! } : null;
}

/**
 * Event data is the amount, or since CAP-67 a map `{ amount, to_muxed_id }`
 * when the receiver is muxed. Missing the map form would drop the transfer.
 */
function eventAmount(data: xdr.ScVal): bigint | null {
  const direct = scvAsBigInt(data);
  if (direct != null) return direct;
  try {
    if (data.switch().value === xdr.ScValType.scvMap().value) {
      for (const entry of data.map() ?? []) {
        if (scvAsString(entry.key()) === "amount") return scvAsBigInt(entry.val());
      }
    }
  } catch {
    /* fall through */
  }
  return null;
}

function scvAsString(v: xdr.ScVal | undefined): string | null {
  if (!v) return null;
  try {
    if (v.switch().value === xdr.ScValType.scvSymbol().value) {
      return v.sym().toString();
    }
    if (v.switch().value === xdr.ScValType.scvString().value) {
      return v.str().toString();
    }
  } catch {
    /* fall through */
  }
  return null;
}

function scvAsAddress(v: xdr.ScVal | undefined): string | null {
  if (!v) return null;
  try {
    if (v.switch().value === xdr.ScValType.scvAddress().value) {
      return Address.fromScAddress(v.address()).toString();
    }
  } catch {
    /* fall through */
  }
  return null;
}

function scvAsBigInt(v: xdr.ScVal): bigint | null {
  try {
    const tag = v.switch().value;
    if (tag === xdr.ScValType.scvI128().value) {
      const parts = v.i128();
      const hi = BigInt(parts.hi().toString());
      const lo = BigInt.asUintN(64, BigInt(parts.lo().toString()));
      return (hi << 64n) | lo;
    }
    if (tag === xdr.ScValType.scvU128().value) {
      const parts = v.u128();
      const hi = BigInt(parts.hi().toString());
      const lo = BigInt.asUintN(64, BigInt(parts.lo().toString()));
      return (hi << 64n) | lo;
    }
    if (tag === xdr.ScValType.scvI64().value) {
      return BigInt(v.i64().toString());
    }
    if (tag === xdr.ScValType.scvU64().value) {
      return BigInt(v.u64().toString());
    }
    if (tag === xdr.ScValType.scvI32().value) {
      return BigInt(v.i32());
    }
    if (tag === xdr.ScValType.scvU32().value) {
      return BigInt(v.u32());
    }
  } catch {
    /* fall through */
  }
  return null;
}

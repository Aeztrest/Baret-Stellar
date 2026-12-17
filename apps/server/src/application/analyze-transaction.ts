import { Keypair, StrKey } from "@stellar/stellar-sdk";
import type { AppConfig } from "../config/index.js";
import type { AnalyzeRequestBody } from "../domain/policy.js";
import type { Decision } from "../domain/decision.js";
import { StellarRpcAdapter, StellarRpcError } from "../infra/stellar-rpc.js";
import { collectTxAccounts } from "../simulation/account-keys.js";
import {
  decodeStellarTransactionXdr,
  unwrapInnerTransaction,
} from "../simulation/tx-decode.js";
import {
  StellarSimulator,
  pickAccountsForSimulation,
} from "../simulation/stellar-simulator.js";
import {
  buildPreAccountsMap,
  extractEstimatedChanges,
} from "../analysis/extract-deltas.js";
import { runRiskDetection } from "../risk/index.js";
import { evaluatePolicy } from "../policy/engine.js";
import { parseSorobanAuthTree } from "../simulation/cpi-parser.js";
import { decodeTransactionOperations } from "../analysis/instruction-decoder.js";
import { generateSuggestions } from "../analysis/suggestion-engine.js";
import { getAuditStore } from "../data/audit-store.js";
import { signVerdict } from "../attestation/sign-verdict.js";

export type AnalyzeTimings = {
  preFetchMs: number;
  simulateMs: number;
  postSimMs: number;
  totalMs: number;
};

export type AnalyzeDeps = {
  config: AppConfig;
  /** Factory returns the configured single-network adapter. */
  createRpc: () => StellarRpcAdapter;
  onAnalyzeTimings?: (t: AnalyzeTimings) => void;
  /** When set, every response is signed — see attestation/sign-verdict.ts. */
  signingKeypair?: Keypair | null;
};

export async function analyzeTransaction(
  body: AnalyzeRequestBody,
  deps: AnalyzeDeps,
): Promise<Decision> {
  const { config, createRpc, onAnalyzeTimings, signingKeypair } = deps;
  const t0 = performance.now();

  if (body.network !== config.stellar.network) {
    throw new WrongNetworkError(config.stellar.network, body.network);
  }

  let envelope;
  try {
    envelope = decodeStellarTransactionXdr(
      body.transactionXdr,
      config.stellar.networkPassphrase,
    );
  } catch (e) {
    // Keep the client-facing message generic — the underlying SDK parse
    // error can include internal library detail that doesn't need to leave
    // the process. The original error is preserved as `cause` for anyone
    // logging server-side.
    throw new AnalyzeValidationError("Invalid transaction XDR", { cause: e });
  }
  const tx = unwrapInnerTransaction(envelope);

  if (body.userWallet && !StrKey.isValidEd25519PublicKey(body.userWallet)) {
    throw new AnalyzeValidationError("Invalid userWallet: not a Stellar G… address");
  }
  const userWallet = body.userWallet ?? null;

  // 1. Discover the set of accounts / contracts / assets in the tx.
  const txAccounts = collectTxAccounts(tx);
  const accountIds = pickAccountsForSimulation(
    txAccounts.classicAccountIds,
    config.maxSimulationOperations,
  );
  const truncatedAccounts =
    txAccounts.classicAccountIds.length > accountIds.length;

  // 2. Simulation: Horizon pre-state in parallel with Soroban preflight.
  const adapter = createRpc();
  const simulator = new StellarSimulator(config, () => adapter);
  const t1 = performance.now();
  const preFetchMs = t1 - t0;

  let simulation;
  try {
    simulation = await simulator.simulate({
      network: config.stellar.network,
      tx,
      accountIdsForPreState: accountIds,
    });
  } catch (e) {
    if (e instanceof StellarRpcError) throw e;
    throw new StellarRpcError(
      "RPC_UNAVAILABLE",
      e instanceof Error ? e.message : String(e),
      e,
    );
  }
  const t2 = performance.now();
  const simulateMs = t2 - t1;

  // 3. Post-sim: balance diffs, sub-invocation tree, operation summary, detectors.
  const preMap = buildPreAccountsMap(simulation.accounts);
  const estimatedChanges = extractEstimatedChanges(
    preMap,
    simulation,
    tx,
    userWallet,
  );

  const cpiTrace = parseSorobanAuthTree(tx);
  const txSummary = decodeTransactionOperations(tx);

  const riskFindings = runRiskDetection({
    config,
    policy: body.policy,
    simulation,
    txAccounts,
    estimatedChanges,
    truncatedAccounts,
    userWallet,
    cpiTrace,
    tx,
    paymentRequirements: body.paymentRequirements,
  });

  const decision = evaluatePolicy({
    network: config.stellar.network,
    policy: body.policy,
    simulation,
    estimatedChanges,
    riskFindings,
    // `simulation.events` carries diagnostic events' raw XDR payloads —
    // contract-internal debug traces, not human-readable text. This used
    // to dump that base64 straight into "warnings," which showed up in
    // the sign screen as an unreadable blob instead of an actual warning.
    // There's currently no genuine human-readable warning source from
    // Soroban preflight to surface here, so leave this empty rather than
    // show something misleading.
    simulationWarnings: [],
    usdcAsset: `${config.stellar.usdcCode}:${config.stellar.usdcIssuer}`,
    usdcContractAddress: config.stellar.usdcContractAddress,
    userWallet,
    integratorRequestId: body.integratorRequestId,
  });

  decision.annotation = {
    summary: txSummary,
    cpiTrace,
  };

  const suggestionResult = generateSuggestions(
    tx,
    decision,
    simulation,
    txSummary,
  );
  decision.suggestions = suggestionResult.suggestions;

  if (signingKeypair) {
    decision.attestation = signVerdict(signingKeypair, tx.hash().toString("hex"), decision);
  }

  const t3 = performance.now();
  const postSimMs = t3 - t2;

  try {
    getAuditStore().record(decision, {
      durationMs: t3 - t0,
      userWallet,
      txContractAddresses: txAccounts.contractAddresses,
    });
  } catch {
    /* audit is best-effort */
  }

  onAnalyzeTimings?.({
    preFetchMs,
    simulateMs,
    postSimMs,
    totalMs: t3 - t0,
  });
  return decision;
}

export class AnalyzeValidationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AnalyzeValidationError";
  }
}

/** The request targeted a different Stellar network than this server runs on. */
export class WrongNetworkError extends AnalyzeValidationError {
  constructor(
    readonly serverNetwork: string,
    readonly requestedNetwork: string,
  ) {
    super(
      `Server is configured for ${serverNetwork}, request asked for ${requestedNetwork}`,
    );
    this.name = "WrongNetworkError";
  }
}

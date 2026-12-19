/**
 * RPC handlers. one per method in @stellar-thorn/ext-protocol's ExtRpc (Stellar build).
 *
 * Many methods land progressively as their subsystems are built; today the
 * wallet lifecycle, balance, transfer, airdrop, sign drain, ledger, history
 * and alerts handlers are real. Anything else throws "not implemented" with
 * a clear hint so the UI surfaces the gap.
 */

import {
  Asset,
  BASE_FEE,
  Keypair,
  Memo,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
  type Networks as NetworksType,
} from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import browser from "webextension-polyfill";
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from "bip39";
import type {
  AnalyzeResponse,
  ExtRpcMethod,
  ExtRpcRequest,
  ExtRpcResponse,
} from "@stellar-thorn/ext-protocol";
import {
  BALANCED_POLICY,
  type ClientFindingCode,
  type GuardPolicy,
} from "@stellar-thorn/swig-guard";

import { dispatch, getSnapshot } from "../state/store";
import { encryptWithPassphrase, decryptWithPassphrase, needsIterationUpgrade } from "../crypto/kdf";
import { checkAttemptAllowed, recordFailedAttempt, recordSuccessfulAttempt } from "../crypto/attempt-limiter";
import { getActiveIndex, isUnlocked, lock, setActiveIndex, unlockWith, useAuthority } from "../crypto/session";
import {
  activeAccountEntry,
  clearKeystore,
  hasKeystore,
  readKeystore,
  toAccountSnapshot,
  updateAccountEntry,
  writeKeystore,
  type AccountEntry,
} from "../db/keystore";
import {
  getHorizon,
  getNetworkPassphrase,
  getSorobanServer,
} from "../rpc/connection";
import { provisionSmartWallet } from "../swig/provision";
import { performSign } from "../wallet-standard/handlers";
import { mandateSeconds as mandateSecondsFor } from "../x402/handlers";
import { closePopupWindow } from "../popup-window";
import {
  peek as peekById,
  take as takeSign,
  size as signQueueSize,
  snapshot as peekSign,
  enqueue as enqueueSign,
  newRequestId,
} from "../wallet-standard/sign-queue";
import { analyzeTransaction } from "../baret/analyze-client";
import { analyzeKeyOptions } from "../baret/analyze-key";
import { pubnetAnalyzeKeySlot } from "../baret/analyze-key-storage";
import { analyzeSep10Challenge } from "../sep/sep10-challenge";
import { trustlineException } from "../sep/trustline-exception";
import { verifyWithdrawal, type WithdrawVerdict } from "../sep/withdraw-verify";
import { browserAnchorAccountsCache } from "../sep/anchor-accounts-storage";
import { anchorInfo, anchorLogin, listAnchors } from "../sep/anchor-service";
import {
  isMandateLive,
  listAllowances,
  promoteAllowance,
  readAllowance,
  setStatus as setAllowanceStatus,
} from "../db/allowances";
import {
  appendHistory,
  getHistoryEntry,
  listHistory,
} from "../db/history";
import { countUnread, dismiss as dismissAlert, listAlerts } from "../db/alerts";
import { deleteSitePermission, listSitePermissions } from "../db/site-permissions";
import {
  preloadActiveSubKeys,
  clearSubKeyCache,
  evictSubKey,
} from "../crypto/sub-key-cache";
import {
  listActiveSubKeysForMerchant,
  setSubKeyStatus,
} from "../db/sub-keys";
import { buildRemoveSubKeyTransaction } from "../swig/sub-keys";
import { refreshSubKeyAfterApproval } from "../swig/sub-key-lifecycle";
import { atomicToUi, parseTransferAuthEntry } from "../x402/parse";

const POLICY_STORAGE_KEY = "baret.policy.v1";
const BACKUP_ACK_STORAGE_KEY = "baret.backupAck.v1";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const STROOPS_PER_XLM = 10_000_000n;

type Handler<M extends ExtRpcMethod> = (
  req: ExtRpcRequest<M>,
) => Promise<ExtRpcResponse<M>>;

const notImplemented = <M extends ExtRpcMethod>(
  method: M,
  hint: string,
): Handler<M> =>
  (async () => {
    throw new Error(`${method} not implemented yet. ${hint}`);
  }) as Handler<M>;

const EMPTY_CHANGES = {
  native: [],
  assets: [],
  trustlines: [],
  allowances: [],
};

/** `GABCD…WXYZ`-style truncation for addresses/contract ids in plain-text advisories. */
function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}

/* ────────────── Wallet lifecycle ────────────── */

const getStateHandler: Handler<"wallet.getState"> = async () => getSnapshot();

const createHandler: Handler<"wallet.create"> = async ({
  passphrase,
  network,
}) => {
  if (await hasKeystore()) {
    throw new Error(
      "A wallet already exists. Reset it before creating another.",
    );
  }
  if (typeof passphrase !== "string" || passphrase.length < 8) {
    throw new Error("Passphrase must be at least 8 characters.");
  }

  const authority = Keypair.random();
  const seedBytes = authority.rawSecretKey();
  const now = Date.now();
  const account0: AccountEntry = {
    index: 0,
    label: "Account 1",
    authorityPubkey: authority.publicKey(),
    smartWalletAddress: null,
    createdAt: now,
  };

  const blob = await encryptWithPassphrase(seedBytes, passphrase);
  await writeKeystore({
    id: "primary",
    blob,
    authorityPubkey: authority.publicKey(),
    smartWalletAddress: null,
    createdAt: now,
    accounts: [account0],
    activeIndex: 0,
  });

  unlockWith(seedBytes, 0);

  // Fresh wallet: the user has not confirmed a backup yet.
  await browser.storage.local.set({ [BACKUP_ACK_STORAGE_KEY]: false });

  dispatch({ type: "network.set", network });
  // Smart-wallet contract not yet provisioned; surface the authority as the
  // logical wallet address so UIs can render a non-null value.
  dispatch({
    type: "wallet.created",
    walletAddress: authority.publicKey(),
    authorityAddress: authority.publicKey(),
    accounts: [toAccountSnapshot(account0)],
    activeAccountIndex: 0,
  });

  return {
    walletAddress: authority.publicKey(),
    authorityAddress: authority.publicKey(),
  };
};

const importHandler: Handler<"wallet.import"> = async ({
  secret,
  passphrase,
  network,
}) => {
  if (await hasKeystore()) {
    throw new Error(
      "A wallet already exists. Reset it before restoring another.",
    );
  }
  if (typeof passphrase !== "string" || passphrase.length < 8) {
    throw new Error("Passphrase must be at least 8 characters.");
  }

  const seedBytes = parseSecretInput(secret);
  const authority = Keypair.fromRawEd25519Seed(Buffer.from(seedBytes));
  const now = Date.now();
  const account0: AccountEntry = {
    index: 0,
    label: "Account 1",
    authorityPubkey: authority.publicKey(),
    smartWalletAddress: null,
    createdAt: now,
  };

  const blob = await encryptWithPassphrase(seedBytes, passphrase);
  await writeKeystore({
    id: "primary",
    blob,
    authorityPubkey: authority.publicKey(),
    smartWalletAddress: null,
    createdAt: now,
    accounts: [account0],
    activeIndex: 0,
  });

  unlockWith(seedBytes, 0);
  seedBytes.fill(0);

  // The user restored from a backup they already hold. no nag needed.
  await browser.storage.local.set({ [BACKUP_ACK_STORAGE_KEY]: true });

  dispatch({ type: "network.set", network });
  dispatch({
    type: "wallet.created",
    walletAddress: authority.publicKey(),
    authorityAddress: authority.publicKey(),
    accounts: [toAccountSnapshot(account0)],
    activeAccountIndex: 0,
  });

  return {
    walletAddress: authority.publicKey(),
    authorityAddress: authority.publicKey(),
  };
};

/**
 * Accepts the same formats `wallet.exportSecret` produces: a BIP-39 mnemonic
 * phrase, the base58 seed shown during onboarding, a 64-char hex seed, or a
 * standard S… Stellar secret key. Returns the raw 32-byte ed25519 root seed
 * — from which account 0 and every derived account (1+) come.
 */
function parseSecretInput(raw: string): Uint8Array {
  const input = raw.trim();
  if (!input) throw new Error("Paste your secret key first.");

  // BIP-39 mnemonic phrase (what the backup screen shows today). The wallet
  // treats the root seed AS BIP-39 entropy (see crypto/hd.ts), so this is
  // the exact inverse of `wallet.exportSecret`'s "mnemonic" format.
  if (input.includes(" ")) {
    if (!validateMnemonic(input)) {
      throw new Error(
        "That recovery phrase doesn't check out. Verify the word order and spelling.",
      );
    }
    const entropyHex = mnemonicToEntropy(input);
    if (entropyHex.length !== 64) {
      throw new Error(
        `That recovery phrase encodes ${entropyHex.length / 2} bytes; Baret's phrases are always 24 words (32 bytes). A phrase from a different wallet may use a shorter word count and isn't supported here.`,
      );
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++)
      out[i] = parseInt(entropyHex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  // S… strkey secret (the standard Stellar format).
  if (/^S[A-Z2-7]{55}$/.test(input)) {
    try {
      return new Uint8Array(StrKey.decodeEd25519SecretSeed(input));
    } catch {
      throw new Error("That S… secret key doesn't decode. Check for typos.");
    }
  }

  // 64-char hex seed.
  if (/^[0-9a-fA-F]{64}$/.test(input)) {
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++)
      out[i] = parseInt(input.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  // Base58 seed (what Baret's backup screen shows).
  const bytes = base58ToBytes(input);
  if (bytes === null) {
    throw new Error(
      "Unrecognized secret format. Paste your 24-word recovery phrase, the key from your Baret backup screen, a 64-character hex seed, or an S… secret key.",
    );
  }
  if (bytes.length !== 32) {
    throw new Error(
      `That key decodes to ${bytes.length} bytes; a wallet seed is 32. Check you copied the whole key.`,
    );
  }
  return bytes;
}

const backupStatusHandler: Handler<"wallet.backupStatus"> = async () => {
  const all = await browser.storage.local.get(BACKUP_ACK_STORAGE_KEY);
  return { acknowledged: all[BACKUP_ACK_STORAGE_KEY] === true };
};

const acknowledgeBackupHandler: Handler<
  "wallet.acknowledgeBackup"
> = async () => {
  await browser.storage.local.set({ [BACKUP_ACK_STORAGE_KEY]: true });
  return { ok: true };
};

const UNLOCK_ATTEMPT_KEY = "wallet.unlock";
const EXPORT_ATTEMPT_KEY = "wallet.exportSecret";

function requireAttemptAllowed(key: string): void {
  const check = checkAttemptAllowed(key);
  if (!check.allowed) {
    const seconds = Math.ceil(check.retryAfterMs / 1000);
    throw new Error(
      `Too many incorrect attempts. Try again in ${seconds}s.`,
    );
  }
}

const unlockHandler: Handler<"wallet.unlock"> = async ({ passphrase }) => {
  requireAttemptAllowed(UNLOCK_ATTEMPT_KEY);
  const row = await readKeystore();
  if (!row) throw new Error("No wallet found on this device.");
  let secret: Uint8Array;
  try {
    secret = await decryptWithPassphrase(row.blob, passphrase);
  } catch (err) {
    recordFailedAttempt(UNLOCK_ATTEMPT_KEY);
    throw err;
  }
  if (secret.length !== 32) {
    secret.fill(0);
    recordFailedAttempt(UNLOCK_ATTEMPT_KEY);
    throw new Error(
      `Keystore seed must be 32 bytes (got ${secret.length}); reset and recreate.`,
    );
  }
  recordSuccessfulAttempt(UNLOCK_ATTEMPT_KEY);

  if (needsIterationUpgrade(row.blob)) {
    // The passphrase was just verified above, so this is the right moment
    // to re-encrypt under the current (higher) PBKDF2 iteration count —
    // otherwise a wallet created before a past bump stays on the weaker
    // setting forever, since decryption alone never needs to touch it.
    const upgradedBlob = await encryptWithPassphrase(secret, passphrase);
    await writeKeystore({ ...row, blob: upgradedBlob });
  }

  unlockWith(secret, row.activeIndex);
  secret.fill(0);

  const active = activeAccountEntry(row);
  await preloadActiveSubKeys(passphrase, active.authorityPubkey);

  const wallet = active.smartWalletAddress ?? active.authorityPubkey;
  dispatch({
    type: "wallet.unlocked",
    walletAddress: wallet,
    authorityAddress: active.authorityPubkey,
    accounts: row.accounts.map(toAccountSnapshot),
    activeAccountIndex: row.activeIndex,
  });
  return { ok: true };
};

const lockHandler: Handler<"wallet.lock"> = async () => {
  clearSubKeyCache();
  lock();
  return { ok: true };
};

const resetHandler: Handler<"wallet.reset"> = async ({ confirmation }) => {
  if (confirmation !== "I-UNDERSTAND") {
    throw new Error('Reset requires the confirmation token "I-UNDERSTAND".');
  }
  lock();
  await clearKeystore();
  await browser.storage.local.remove(BACKUP_ACK_STORAGE_KEY);
  dispatch({ type: "wallet.reset" });
  return { ok: true };
};

const exportSecretHandler: Handler<"wallet.exportSecret"> = async ({
  passphrase,
  format,
}) => {
  requireAttemptAllowed(EXPORT_ATTEMPT_KEY);
  const row = await readKeystore();
  if (!row) throw new Error("No wallet to export.");
  let seed: Uint8Array;
  try {
    seed = await decryptWithPassphrase(row.blob, passphrase);
  } catch (err) {
    recordFailedAttempt(EXPORT_ATTEMPT_KEY);
    throw err;
  }
  recordSuccessfulAttempt(EXPORT_ATTEMPT_KEY);
  try {
    if (format === "hex") return { secret: bytesToHex(seed) };
    if (format === "base58") return { secret: bytesToBase58(seed) };
    if (format === "mnemonic") {
      // 32-byte seed → 24-word BIP39 mnemonic (the root every account derives from).
      return { secret: entropyToMnemonic(bytesToHex(seed)) };
    }
    throw new Error(`Unknown export format: ${format}`);
  } finally {
    seed.fill(0);
  }
};

/**
 * Records a transaction the wallet itself built and submitted. The post-sign
 * monitor reconciles every confirmed transaction against history and raises a
 * high "drift" alert for anything it can't match, so an unrecorded
 * wallet-initiated send would report the user's own action as an intrusion.
 * Best-effort: the transaction is already on the network, so a failed write
 * must not turn a success into an error.
 */
async function recordOwnTransaction(entry: {
  type: "send" | "receive";
  hash: string;
  summary: string;
}): Promise<void> {
  try {
    await appendHistory({
      type: entry.type,
      accountPubkey: requireActiveAccountPubkey(),
      signature: entry.hash,
      origin: null,
      summary: entry.summary,
      decision: "allow",
      reasons: [],
      broadcast: entry.type === "send",
      createdAt: Date.now(),
    });
  } catch (err) {
    console.warn("[BARET] couldn't record own transaction:", err);
  }
}

const airdropHandler: Handler<"wallet.airdrop"> = async () => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  const snap = getSnapshot();
  if (snap.network !== "testnet") {
    throw new Error("Friendbot is only available on testnet.");
  }
  const authority = useAuthority();
  const res = await fetch(
    `${FRIENDBOT_URL}?addr=${encodeURIComponent(authority.publicKey())}`,
  );
  if (!res.ok) {
    const text = await safeText(res);
    // Already-funded accounts return 400. treat as success since the account
    // already holds testnet XLM and the user can proceed.
    if (res.status === 400 && /already funded|op_already_exists/i.test(text)) {
      return { transactionHash: "already-funded", amountXlm: 0 };
    }
    throw new Error(
      `Friendbot rate-limited or unavailable. (${res.status}) ${text}`,
    );
  }
  const body = (await res.json()) as { hash?: string };
  if (body.hash) {
    await recordOwnTransaction({
      type: "receive",
      hash: body.hash,
      summary: "Received test XLM from Friendbot",
    });
  }
  return {
    transactionHash: body.hash ?? "unknown",
    amountXlm: 10_000, // friendbot default
  };
};

const provisionSmartWalletHandler: Handler<
  "wallet.provisionSmartWallet"
> = async () => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  const horizon = getHorizon();
  const result = await provisionSmartWallet(horizon);

  // Refresh the live session snapshot with the newly-deployed address —
  // otherwise `getSnapshot().walletAddress` (what x402/wallet-standard code
  // reads to know where payments come FROM) stays stale until the next
  // unlock, even though the keystore itself is already correct.
  const row = await readKeystore();
  if (row) {
    const active = activeAccountEntry(row);
    dispatch({
      type: "account.updated",
      walletAddress: active.smartWalletAddress ?? active.authorityPubkey,
      authorityAddress: active.authorityPubkey,
      accounts: row.accounts.map(toAccountSnapshot),
      activeAccountIndex: row.activeIndex,
    });
  }

  return result;
};

/* ────────────── Multi-account ────────────── */

const listAccountsHandler: Handler<"wallet.listAccounts"> = async () => {
  const row = await readKeystore();
  if (!row) throw new Error("No wallet found.");
  return { accounts: row.accounts.map(toAccountSnapshot), activeIndex: row.activeIndex };
};

/**
 * Derives the next account (index = current max + 1) from the already-
 * unlocked root seed and switches to it. No passphrase re-entry needed —
 * the root secret is already in session memory.
 */
const addAccountHandler: Handler<"wallet.addAccount"> = async ({ label }) => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  const row = await readKeystore();
  if (!row) throw new Error("No wallet found.");

  const nextIndex = Math.max(...row.accounts.map((a) => a.index)) + 1;
  // useAuthority() only ever returns the ACTIVE account's key; deriving a
  // fresh index needs the root seed directly. Temporarily point the session
  // at the new index to derive it, since useAuthority() is the only sanctioned
  // way to read the unlocked secret out of session.ts.
  const previousIndex = getActiveIndex();
  setActiveIndex(nextIndex);
  const derived = useAuthority({ isAutomatic: true });
  setActiveIndex(previousIndex);

  const entry: AccountEntry = {
    index: nextIndex,
    label: label?.trim() || `Account ${nextIndex + 1}`,
    authorityPubkey: derived.publicKey(),
    smartWalletAddress: null,
    createdAt: Date.now(),
  };
  const updated: typeof row = { ...row, accounts: [...row.accounts, entry], activeIndex: nextIndex };
  await writeKeystore(updated);
  setActiveIndex(nextIndex);

  dispatch({
    type: "account.switched",
    walletAddress: entry.authorityPubkey,
    authorityAddress: entry.authorityPubkey,
    accounts: updated.accounts.map(toAccountSnapshot),
    activeAccountIndex: nextIndex,
  });

  return toAccountSnapshot(entry);
};

const switchAccountHandler: Handler<"wallet.switchAccount"> = async ({ index }) => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  const row = await readKeystore();
  if (!row) throw new Error("No wallet found.");
  const entry = row.accounts.find((a) => a.index === index);
  if (!entry) throw new Error(`No account at index ${index}.`);

  setActiveIndex(index);
  await writeKeystore({ ...row, activeIndex: index });

  const wallet = entry.smartWalletAddress ?? entry.authorityPubkey;
  dispatch({
    type: "account.switched",
    walletAddress: wallet,
    authorityAddress: entry.authorityPubkey,
    accounts: row.accounts.map(toAccountSnapshot),
    activeAccountIndex: index,
  });
  return { ok: true };
};

const renameAccountHandler: Handler<"wallet.renameAccount"> = async ({ index, label }) => {
  const trimmed = label.trim();
  if (!trimmed) throw new Error("Label can't be empty.");
  const row = await readKeystore();
  if (!row) throw new Error("No wallet found.");
  if (!row.accounts.some((a) => a.index === index)) {
    throw new Error(`No account at index ${index}.`);
  }
  const updated = await updateAccountEntry(row, index, { label: trimmed });

  if (index === row.activeIndex) {
    const active = activeAccountEntry(updated);
    dispatch({
      type: "account.switched",
      walletAddress: active.smartWalletAddress ?? active.authorityPubkey,
      authorityAddress: active.authorityPubkey,
      accounts: updated.accounts.map(toAccountSnapshot),
      activeAccountIndex: updated.activeIndex,
    });
  }
  return { ok: true };
};

const policyReadHandler: Handler<"policy.read"> = async () => loadPolicy();

const policyWriteHandler: Handler<"policy.write"> = async ({ policy }) => {
  await browser.storage.local.set({ [POLICY_STORAGE_KEY]: policy });
  return { ok: true };
};

// Circle's USDC issuers per network. used to surface the wallet's USDC
// balance (the asset x402 payments spend in).
const USDC_ISSUER: Record<string, string> = {
  testnet: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  pubnet: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
};

const balanceHandler: Handler<"wallet.balance"> = async ({ address }) => {
  const snap = getSnapshot();
  const target = address ?? snap.authorityAddress;
  if (!target)
    throw new Error("No address available: wallet not initialized.");
  const horizon = getHorizon();
  try {
    const account = await horizon.loadAccount(target);
    const nativeBal = account.balances.find((b) => b.asset_type === "native");
    const stroops = nativeBal ? xlmToStroops(nativeBal.balance) : "0";

    const usdcIssuer = USDC_ISSUER[snap.network] ?? USDC_ISSUER.testnet;
    const usdcBal = account.balances.find(
      (b) =>
        b.asset_type !== "native" &&
        "asset_code" in b &&
        b.asset_code === "USDC" &&
        b.asset_issuer === usdcIssuer,
    );
    return {
      stroops,
      usdc: usdcBal && "balance" in usdcBal ? usdcBal.balance : null,
      hasUsdcTrustline: !!usdcBal,
      exists: true,
    };
  } catch (err) {
    if (isHorizonNotFound(err))
      return { stroops: "0", usdc: null, hasUsdcTrustline: false, exists: false };
    throw err;
  }
};

const transferXlmHandler: Handler<"wallet.transferXlm"> = async ({
  to,
  amountXlm,
  memo,
}) => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  if (!Number.isFinite(amountXlm) || amountXlm <= 0) {
    throw new Error("Amount must be a positive number.");
  }
  if (!StrKey.isValidEd25519PublicKey(to)) {
    throw new Error("Invalid recipient address.");
  }
  const memoText = typeof memo === "string" ? memo.trim() : "";
  if (Buffer.byteLength(memoText, "utf8") > 28) {
    throw new Error("Memo is longer than 28 bytes.");
  }

  const authority = useAuthority();
  const horizon = getHorizon();
  const passphrase = getNetworkPassphrase();
  const sourceAccount = await horizon.loadAccount(authority.publicKey());

  const builder = new TransactionBuilder(sourceAccount, {
    fee: BASE_FEE,
    networkPassphrase: passphrase as NetworksType,
  }).addOperation(
    Operation.payment({
      destination: to,
      asset: Asset.native(),
      amount: amountXlm.toFixed(7),
    }),
  );
  if (memoText) builder.addMemo(Memo.text(memoText));
  const tx = builder.setTimeout(60).build();
  tx.sign(authority);

  try {
    const result = await horizon.submitTransaction(tx);
    await recordOwnTransaction({
      type: "send",
      hash: result.hash,
      summary: `Sent ${amountXlm} XLM to ${shortId(to)}`,
    });
    return { transactionHash: result.hash };
  } catch (err) {
    throw new Error(horizonSubmitErrorMessage(err));
  }
};

const addUsdcTrustlineHandler: Handler<
  "wallet.addUsdcTrustline"
> = async () => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  const snap = getSnapshot();
  const issuer = USDC_ISSUER[snap.network] ?? USDC_ISSUER.testnet!;

  const authority = useAuthority();
  const horizon = getHorizon();
  const passphrase = getNetworkPassphrase();
  const sourceAccount = await horizon.loadAccount(authority.publicKey());

  const tx = new TransactionBuilder(sourceAccount, {
    fee: BASE_FEE,
    networkPassphrase: passphrase as NetworksType,
  })
    .addOperation(
      Operation.changeTrust({
        asset: new Asset("USDC", issuer),
      }),
    )
    .setTimeout(60)
    .build();
  tx.sign(authority);

  try {
    const result = await horizon.submitTransaction(tx);
    await recordOwnTransaction({
      type: "send",
      hash: result.hash,
      summary: "Added a USDC trustline",
    });
    return { transactionHash: result.hash };
  } catch (err) {
    throw new Error(horizonSubmitErrorMessage(err));
  }
};

/**
 * Horizon submit failures bury the useful result codes in
 * `response.data.extras.result_codes`. Surface them in the error message so
 * the UI can map them to human copy (and show the raw code as detail).
 */
function horizonSubmitErrorMessage(err: unknown): string {
  const e = err as {
    response?: {
      data?: {
        extras?: {
          result_codes?: { transaction?: string; operations?: string[] };
        };
      };
    };
    message?: string;
  };
  const codes = e?.response?.data?.extras?.result_codes;
  if (codes) {
    const parts = [
      ...(codes.transaction ? [codes.transaction] : []),
      ...(codes.operations ?? []),
    ];
    if (parts.length > 0) return parts.join(", ");
  }
  return err instanceof Error ? err.message : String(err);
}

/* ────────────── Network ────────────── */

const networkSet: Handler<"network.set"> = async ({ network }) => {
  dispatch({ type: "network.set", network });
  return { ok: true };
};

/* ────────────── Allowance ledger ────────────── */

/** Throws if no wallet exists yet — every ledger/history/sub-key handler needs an account to scope to. */
function requireActiveAccountPubkey(): string {
  const accountPubkey = getSnapshot().authorityAddress;
  if (!accountPubkey) throw new Error("No wallet initialized.");
  return accountPubkey;
}

const ledgerListHandler: Handler<"ledger.list"> = async ({ filter } = {}) => {
  return listAllowances(requireActiveAccountPubkey(), filter);
};

const ledgerPauseHandler: Handler<"ledger.pause"> = async ({
  merchantOrigin,
}) => {
  const all = await listAllowances(requireActiveAccountPubkey());
  const target = all.find((a) => a.merchantOrigin === merchantOrigin);
  if (!target) throw new Error(`No allowance found for ${merchantOrigin}`);
  await setAllowanceStatus(target.id, "paused");
  return { ok: true };
};

const ledgerUnpauseHandler: Handler<"ledger.unpause"> = async ({
  merchantOrigin,
}) => {
  const all = await listAllowances(requireActiveAccountPubkey());
  const target = all.find((a) => a.merchantOrigin === merchantOrigin);
  if (!target) throw new Error(`No allowance found for ${merchantOrigin}`);
  await setAllowanceStatus(target.id, "active");
  return { ok: true };
};

const ledgerRevokeHandler: Handler<"ledger.revoke"> = async ({
  merchantOrigin,
}) => {
  if (!isUnlocked()) throw new Error("Unlock the wallet first.");
  const accountPubkey = requireActiveAccountPubkey();
  const all = await listAllowances(accountPubkey);
  const target = all.find((a) => a.merchantOrigin === merchantOrigin);
  if (!target) throw new Error(`No allowance found for ${merchantOrigin}`);

  // Every active key, including one bound to a retired policy version: it
  // is still a signer on the wallet until removed.
  const subKeys = await listActiveSubKeysForMerchant(accountPubkey, merchantOrigin);

  if (subKeys.length === 0) {
    await setAllowanceStatus(target.id, "revoked");
    await appendHistory({
      type: "alert",
      accountPubkey,
      signature: null,
      origin: merchantOrigin,
      summary: `Revoked allowance for ${merchantOrigin} (local-only: no on-chain sub-key)`,
      decision: "block",
      reasons: ["No active smart-wallet sub-key registered for this merchant"],
      broadcast: false,
      createdAt: Date.now(),
    });
    return { signRequestId: `local-${Date.now()}` };
  }

  // Registering/removing a wallet signer is a configuration action the
  // extension performs directly with the already-unlocked authority — same
  // as provisioning itself (`swig/provision.ts`) — not a per-payment action
  // needing a popup review. See `swig/sub-keys.ts`'s header.
  const authority = useAuthority();
  let signature = "";
  for (const subKey of subKeys) {
    signature = await buildRemoveSubKeyTransaction(authority, subKey.pubkey);
    await setSubKeyStatus(subKey.pubkey, "revoked", { revokeSignature: signature });
    evictSubKey(subKey.pubkey);
  }
  await setAllowanceStatus(target.id, "revoked");
  await appendHistory({
    type: "alert",
    accountPubkey,
    signature,
    origin: merchantOrigin,
    summary: `Revoked ${merchantOrigin} on-chain (smart-wallet remove_signer)`,
    decision: "block",
    reasons: ["User-initiated on-chain revoke"],
    broadcast: true,
    createdAt: Date.now(),
  });

  return { signRequestId: `onchain-${Date.now()}` };
};

/* ────────────── History + alerts ────────────── */

const historyListHandler: Handler<"history.list"> = async ({ filter } = {}) => {
  return listHistory({ ...filter, accountPubkey: requireActiveAccountPubkey() });
};

const historyDetailHandler: Handler<"history.detail"> = async ({ id }) => {
  const r = await getHistoryEntry(id);
  // Every other history/allowance/sub-key/site-permission accessor is
  // account-scoped (see historyListHandler above) — a bare id lookup with
  // no ownership check would let any account read any other account's
  // history entry (origin, signature, decision reasons) just by supplying
  // its id.
  if (!r || r.accountPubkey !== requireActiveAccountPubkey()) {
    throw new Error("History entry not found");
  }
  let analysis: unknown = null;
  const json = (r as { analysisJson?: string }).analysisJson;
  if (json) {
    try {
      analysis = JSON.parse(json);
    } catch {
      /* ignore */
    }
  }
  return { ...r, analysis };
};

/* ────────────── Connected-site trust ────────────── */

const sitePermissionsListHandler: Handler<"sitePermissions.list"> = async () => {
  const rows = await listSitePermissions(requireActiveAccountPubkey());
  return rows.map((r) => ({
    origin: r.origin,
    status: r.status,
    grantedAt: r.grantedAt,
    remembered: r.remembered,
  }));
};

const sitePermissionsRevokeHandler: Handler<"sitePermissions.revoke"> = async ({ origin }) => {
  await deleteSitePermission(requireActiveAccountPubkey(), origin);
  return { ok: true };
};

const alertsListHandler: Handler<"alerts.list"> = async ({
  includeDismissed,
} = {}) => {
  return listAlerts({ includeDismissed });
};

const alertsDismissHandler: Handler<"alerts.dismiss"> = async ({ id }) => {
  await dismissAlert(id);
  const remaining = await countUnread();
  dispatch({ type: "alerts.set", count: remaining });
  return { ok: true };
};

/* ────────────── Sign request drain (popup invokes after user verdict) ────────────── */

const txPeekRequestHandler: Handler<"tx.peekRequest"> = async () => peekSign();

const txAnalyzeRequestHandler: Handler<"tx.analyzeRequest"> = async ({
  requestId,
}) => {
  const req = peekById(requestId);
  if (!req)
    throw new Error(
      "Sign request not found: it may already have been processed.",
    );
  const snap = getSnapshot();
  if (!snap.authorityAddress) throw new Error("Wallet not initialized.");
  if (req.kind === "message" || req.kind === "connect") {
    const note =
      req.kind === "connect"
        ? "Site is requesting connection. No funds move until you approve a signature."
        : "Plain message: no funds move on-chain.";
    return {
      decision: "advisory" as const,
      safe: true,
      blockingReasons: [],
      advisoryReasons: [note],
      reasons: [note],
      riskFindings: [],
      estimatedChanges: EMPTY_CHANGES,
      simulationWarnings: [],
      offline: false,
    };
  }
  if (req.kind === "authEntry") {
    // An auth entry doesn't carry a full transaction to run through
    // `analyzeTransaction`'s simulator, so this used to just say "no
    // on-chain submit yet" and call it safe — meaning the popup never told
    // the user what the entry actually authorizes, only what the calling
    // page *claimed*. A page (or a compromised/malicious one) can show
    // "$0.001" while handing the wallet an entry that really authorizes
    // 10 USDC; nothing here caught that. Decode the entry's own invocation
    // (same ground-truth parse `tryAutoApproveX402AuthEntry` uses to gate
    // silent auto-approval) and surface the REAL amount + destination, so a
    // mismatch is visible in the one place a dApp's UI can't lie: the data
    // being cryptographically signed.
    const intent = parseTransferAuthEntry(req.payloadBase64);
    if (!intent) {
      const note =
        "Baret couldn't decode what this authorization actually does — it isn't a recognized token transfer. There's nothing to compare against what the site told you, so treat this as unverified.";
      return {
        decision: "advisory" as const,
        safe: false,
        blockingReasons: [],
        advisoryReasons: [note],
        reasons: [note],
        riskFindings: [],
        estimatedChanges: EMPTY_CHANGES,
        simulationWarnings: [],
        offline: false,
      };
    }
    const amountUi = atomicToUi(intent.amountAtomic);
    const note = `This authorizes sending ${amountUi.toFixed(7)} of ${shortId(intent.contract)} from your wallet to ${shortId(intent.to)}. Compare this against what the site quoted you before signing.`;

    // Ground truth also lets us check the asset itself. `tryAutoApproveX402AuthEntry`
    // already checks `allowedAssets` before silently auto-signing, but a
    // "defer" out of that path used to land here with no signal at all — a
    // look-alike token (same symbol, different issuer/contract) would sail
    // through this popup exactly like a legitimate first payment. Surface it
    // as a real, hold-to-override block instead of a delta row the user has
    // to notice unprompted.
    const policy = await loadPolicy();
    if (
      policy.allowedAssets &&
      policy.allowedAssets.length > 0 &&
      !policy.allowedAssets.includes(intent.contract)
    ) {
      const warning = `${note} This asset isn't on your trusted-assets list — it may be a look-alike token, not the one you meant to pay in.`;
      return {
        decision: "block" as const,
        safe: false,
        blockingReasons: [warning],
        advisoryReasons: [],
        reasons: [warning],
        riskFindings: [
          {
            code: "X402_ASSET_NOT_ALLOWED" satisfies ClientFindingCode,
            severity: "high" as const,
            message: `Paying in an untrusted asset (${shortId(intent.contract)}), not your allow-listed USDC.`,
          },
        ],
        estimatedChanges: {
          native: [],
          assets: [
            {
              accountId: intent.from,
              asset: intent.contract,
              assetCode: "",
              assetIssuer: null,
              preBalance: "",
              postBalance: "",
              delta: `-${intent.amountAtomic}`,
              decimals: 7,
            },
          ],
          trustlines: [],
          allowances: [],
        },
        simulationWarnings: [],
        offline: false,
      };
    }

    // Ground truth is worth SHOWING on every recognized transfer (the
    // `reasons` line below always renders), but it should only be scored as
    // a caution when there's actually something to be cautious about. A
    // plain, in-cap, allow-listed micropayment is exactly the case Baret is
    // supposed to clear quietly — treating every auth-entry sign as
    // "advisory" regardless of content (the original version of this fix)
    // meant a completely normal $0.001 payment showed the same "sign with
    // caution" verdict as a payment 2500x larger, defeating the point of
    // having a verdict at all. Only escalate when the amount alone would
    // already have forced a human decision elsewhere in the pipeline (it
    // exceeds the user's own per-tx cap) — that's a real, earned signal,
    // not decoration.
    const isUnusuallyLarge =
      policy.maxX402PerTx !== undefined && amountUi > policy.maxX402PerTx;
    const reason = isUnusuallyLarge
      ? `${note} This is larger than your usual per-payment cap (${policy.maxX402PerTx}) — read carefully before signing.`
      : note;
    const decision: "advisory" | "allow" = isUnusuallyLarge ? "advisory" : "allow";

    return {
      decision,
      safe: true,
      blockingReasons: [],
      advisoryReasons: isUnusuallyLarge ? [reason] : [],
      reasons: [reason],
      riskFindings: [],
      estimatedChanges: {
        native: [],
        assets: [
          {
            accountId: intent.from,
            asset: intent.contract,
            assetCode: "",
            assetIssuer: null,
            preBalance: "",
            postBalance: "",
            delta: `-${intent.amountAtomic}`,
            decimals: 7,
          },
        ],
        trustlines: [],
        allowances: [],
      },
      simulationWarnings: [],
      offline: false,
    };
  }
  // A SEP-10 login challenge is a harmless-looking `manage_data` transaction to
  // the analyze server, and a fake one (real sequence, extra spend operations)
  // looks identical. Decide anything challenge-shaped here, before the server.
  const challenge = await analyzeSep10Challenge(req.payloadBase64, {
    origin: req.origin,
    userAccount: snap.authorityAddress,
    networkPassphrase: getNetworkPassphrase(snap.network),
  });
  if (challenge) return challenge;

  // A payment to an account an anchor controls must be exactly the withdrawal
  // the anchor asked for. A mismatch (or no way to check) never reaches the
  // server; a match still gets the normal analysis, with a line saying so.
  const withdrawal = await verifyWithdrawal(req.payloadBase64, {
    passphrase: getNetworkPassphrase(snap.network),
    authority: snap.authorityAddress,
    accountsCache: browserAnchorAccountsCache,
  });
  if (withdrawal?.kind === "block") return withdrawal.response;

  const policy = await loadPolicy();

  // Strict policies block trustline changes, which would also block the
  // trustline an anchor flow needs. Relax exactly those two rules for a
  // transaction whose trustline changes are all for an asset the wallet or an
  // allow-listed anchor vouches for (`sep/trustline-exception.ts`).
  const exception =
    policy.blockTrustlineChanges || policy.blockUnlimitedTrustlines
      ? await trustlineException(req.payloadBase64, {
          passphrase: getNetworkPassphrase(snap.network),
          authority: snap.authorityAddress,
          canonical: { code: "USDC", issuer: USDC_ISSUER[snap.network] ?? USDC_ISSUER.testnet! },
        })
      : null;

  const result = await analyzeTransaction(
    {
      network: snap.network,
      transactionXdr: req.payloadBase64,
      userWallet: snap.authorityAddress,
      policy: exception
        ? { ...policy, blockTrustlineChanges: false, blockUnlimitedTrustlines: false }
        : policy,
    },
    analyzeKeyOptions(snap.network, pubnetAnalyzeKeySlot),
  );
  const withNote = exception ? { ...result, reasons: [...result.reasons, exception.note] } : result;
  return annotateWithdrawal(withNote, withdrawal);
};

function annotateWithdrawal(
  result: AnalyzeResponse,
  verdict: WithdrawVerdict | null,
): AnalyzeResponse {
  if (verdict?.kind !== "annotate") return result;
  return {
    ...result,
    decision: verdict.advisory && result.decision === "allow" ? "advisory" : result.decision,
    reasons: [...result.reasons, verdict.note],
    advisoryReasons: verdict.advisory ? [...result.advisoryReasons, verdict.note] : result.advisoryReasons,
    riskFindings: [...result.riskFindings, ...verdict.findings],
  };
}

/**
 * The active policy, falling back to `BALANCED_POLICY` — the documented
 * "production default" (see packages/swig-guard/src/policy.ts) — until the
 * user explicitly saves one. This must be the single fallback everywhere
 * policy is read: the sign/analyze pipeline previously fell back to `{}`
 * here while the options-page read handler fell back to `BALANCED_POLICY`,
 * so a wallet that had never saved a policy showed "Balanced" as active in
 * settings while actually enforcing nothing — every block gate in
 * policy/engine.ts is opt-in per flag, so an empty policy blocks almost
 * nothing.
 */
async function loadPolicy(): Promise<GuardPolicy> {
  const all = await browser.storage.local.get(POLICY_STORAGE_KEY);
  return (all[POLICY_STORAGE_KEY] as GuardPolicy | undefined) ?? BALANCED_POLICY;
}

/**
 * Called after each sign/connect decision. When the queue is empty, end the
 * sign flow AND close the programmatically-opened popup window. otherwise the
 * dedicated window lingers on the Home screen after the user signs.
 */
function endSignFlowIfDrained(): void {
  if (signQueueSize() === 0) {
    dispatch({ type: "sign.end" });
    void closePopupWindow();
  }
}

const txSignHandler: Handler<"tx.sign"> = async ({
  requestId,
  accept,
  remember,
  overridden,
}) => {
  const req = takeSign(requestId);
  if (!req)
    throw new Error(
      "Unknown sign request: it may have already been processed.",
    );
  const accountPubkey = requireActiveAccountPubkey();

  if (req.kind === "connect") {
    if (!accept) {
      req.reject(new Error("User rejected the connection."));
      endSignFlowIfDrained();
      return { rejection: "User declined" };
    }
    req.resolve({ kind: "connect", rememberOrigin: remember === true });
    endSignFlowIfDrained();
    return { ok: true };
  }

  if (!accept) {
    req.reject(new Error("User declined the signature."));
    endSignFlowIfDrained();
    await appendHistory({
      type: "dapp",
      accountPubkey,
      signature: null,
      origin: req.origin,
      summary: `Declined ${kindLabel(req.kind)} from ${req.origin}`,
      decision: "block",
      reasons: ["User declined at sign request"],
      broadcast: false,
      createdAt: Date.now(),
    });
    return { rejection: "User declined" };
  }
  try {
    const result = await performSign(req.kind, req.payloadBase64, {
      signerPubkey: req.signerPubkey,
      validUntilLedger: req.validUntilLedger,
    });
    req.resolve(result);
    endSignFlowIfDrained();

    // Manual approval of an x402 payment establishes or renews trust: promote
    // the allowance to a live mandate so future payments to this merchant can
    // auto-sign — bounded by mandateMaxAgeDays before requiring re-approval.
    // Guarded by the nonce the popup actually observed; a stale nonce (the
    // mandate changed mid-approval) fails closed and simply leaves the next
    // payment to prompt again, it never widens access on its own.
    if (req.x402Mandate) {
      const policy = await loadPolicy();
      const mandateSeconds = mandateSecondsFor(policy);
      // Read BEFORE promoting: promotion makes every mandate look live. A
      // mandate that had lapsed (or never existed) means any sub-key lapsed
      // with it on-chain and needs replacing, not just the local row extending.
      const before = await readAllowance(req.x402Mandate.allowanceId);
      const mandateWasLive = before ? isMandateLive(before) : false;
      const promoted = await promoteAllowance(
        req.x402Mandate.allowanceId,
        req.x402Mandate.nonce,
        mandateSeconds,
      );
      if (!promoted.ok) {
        console.warn(
          `[BARET] mandate promotion skipped for ${req.x402Mandate.allowanceId}: ${promoted.reason}`,
        );
      } else {
        // Awaited (not fire-and-forget): the signed payment was already
        // handed back via `req.resolve` above and the popup already closed
        // via `endSignFlowIfDrained`, so this only delays this RPC call's
        // own response — not the payment. Fire-and-forget here risks the
        // MV3 service worker being torn down mid-provisioning. Best-effort:
        // it never unwinds the payment (see `swig/sub-key-lifecycle.ts`).
        try {
          await refreshSubKeyAfterApproval({
            allowanceId: req.x402Mandate.allowanceId,
            merchantOrigin: req.x402Mandate.merchantOrigin,
            mandateSeconds,
            mandateWasLive,
          });
        } catch (err) {
          console.warn(`[BARET] sub-key refresh failed for ${req.x402Mandate.merchantOrigin}:`, err);
        }
      }
    }

    // A dApp submits what it asked us to sign; without the hash here the
    // post-sign monitor saw every dApp transaction as unknown and raised a
    // high drift alert for it (found in the 2026-12-19 pilot rehearsal).
    const signature =
      result.kind === "transactionAndSend"
        ? result.signature
        : result.kind === "transaction"
          ? result.hash
          : null;
    await appendHistory({
      type: "dapp",
      accountPubkey,
      signature,
      origin: req.origin,
      summary: `Signed ${kindLabel(req.kind)} for ${req.origin}`,
      decision: "allow",
      reasons: overridden ? ["User held to override a Blocked verdict"] : [],
      broadcast: result.kind === "transactionAndSend",
      createdAt: Date.now(),
    });
    if (result.kind === "transactionAndSend")
      return { signed: result.signedTxXdr, signature: result.signature };
    if (result.kind === "transaction")
      return { signed: result.signedTxXdr };
    if (result.kind === "x402Payment")
      return { signed: result.signedTxXdr };
    if (result.kind === "authEntry")
      return { signed: result.signedAuthEntry };
    if (result.kind === "message")
      return { signature: result.signedMessage };
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    req.reject(new Error(message));
    endSignFlowIfDrained();
    await appendHistory({
      type: "alert",
      accountPubkey,
      signature: null,
      origin: req.origin,
      summary: `Sign failed for ${req.origin}`,
      decision: "block",
      reasons: [message],
      broadcast: false,
      createdAt: Date.now(),
    });
    throw err;
  }
};

function kindLabel(
  kind:
    | "message"
    | "transaction"
    | "transactionAndSend"
    | "authEntry"
    | "x402Payment"
    | "connect",
): string {
  if (kind === "connect") return "connect";
  if (kind === "message") return "message";
  if (kind === "authEntry") return "auth entry";
  if (kind === "x402Payment") return "x402 payment";
  if (kind === "transactionAndSend") return "+broadcast tx";
  return "transaction";
}

/* ────────────── Registry ────────────── */

export const handlers: { [M in ExtRpcMethod]: Handler<M> } = {
  "wallet.getState": getStateHandler,
  "wallet.create": createHandler,
  "wallet.import": importHandler,
  "wallet.unlock": unlockHandler,
  "wallet.lock": lockHandler,
  "wallet.reset": resetHandler,
  "wallet.exportSecret": exportSecretHandler,
  "wallet.backupStatus": backupStatusHandler,
  "wallet.acknowledgeBackup": acknowledgeBackupHandler,
  "wallet.airdrop": airdropHandler,
  "wallet.provisionSmartWallet": provisionSmartWalletHandler,
  "wallet.balance": balanceHandler,
  "wallet.transferXlm": transferXlmHandler,
  "wallet.addUsdcTrustline": addUsdcTrustlineHandler,
  "wallet.listAccounts": listAccountsHandler,
  "wallet.addAccount": addAccountHandler,
  "wallet.switchAccount": switchAccountHandler,
  "wallet.renameAccount": renameAccountHandler,

  "anchor.list": async () => listAnchors(),
  "anchor.login": ({ domain }) => anchorLogin(domain),
  "anchor.info": ({ domain }) => anchorInfo(domain),

  "network.set": networkSet,

  "tx.sign": txSignHandler,
  "tx.send": notImplemented(
    "tx.send",
    "wallet-initiated send arrives with the Send page polish",
  ),
  "tx.peekRequest": txPeekRequestHandler,
  "tx.analyzeRequest": txAnalyzeRequestHandler,

  "ledger.list": ledgerListHandler,
  "ledger.revoke": ledgerRevokeHandler,
  "ledger.pause": ledgerPauseHandler,
  "ledger.unpause": ledgerUnpauseHandler,

  "policy.read": policyReadHandler,
  "policy.write": policyWriteHandler,

  "history.list": historyListHandler,
  "history.detail": historyDetailHandler,

  "alerts.list": alertsListHandler,
  "alerts.dismiss": alertsDismissHandler,

  "sitePermissions.list": sitePermissionsListHandler,
  "sitePermissions.revoke": sitePermissionsRevokeHandler,
};

/* ────────────── Helpers ────────────── */

function xlmToStroops(decimal: string): string {
  const [whole, frac = ""] = decimal.split(".");
  const fracPadded = (frac + "0000000").slice(0, 7);
  return (
    BigInt(whole ?? "0") * STROOPS_PER_XLM +
    BigInt(fracPadded || "0")
  ).toString();
}

function isHorizonNotFound(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { response?: { status?: number }; name?: string };
  return e.response?.status === 404 || e.name === "NotFoundError";
}

async function safeText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

function bytesToHex(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += b[i]!.toString(16).padStart(2, "0");
  return s;
}

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function bytesToBase58(b: Uint8Array): string {
  let n = 0n;
  for (const byte of b) n = (n << 8n) | BigInt(byte);
  let out = "";
  while (n > 0n) {
    const r = Number(n % 58n);
    out = BASE58_ALPHABET[r]! + out;
    n = n / 58n;
  }
  for (const byte of b) {
    if (byte === 0) out = "1" + out;
    else break;
  }
  return out;
}

/** Inverse of `bytesToBase58`. Returns null when the string isn't base58. */
function base58ToBytes(s: string): Uint8Array | null {
  let n = 0n;
  let leadingZeros = 0;
  let counting = true;
  for (const ch of s) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) return null;
    if (counting && ch === "1") leadingZeros++;
    else counting = false;
    n = n * 58n + BigInt(idx);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (let i = 0; i < leadingZeros; i++) bytes.unshift(0);
  return new Uint8Array(bytes);
}

// Re-export Networks for any consumer that needs the passphrase enum.
export { Networks };

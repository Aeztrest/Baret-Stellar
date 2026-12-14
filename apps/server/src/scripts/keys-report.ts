/**
 * Per-key usage report, read straight from `BARET_DATA_DIR/keys.json`.
 *
 *   pnpm --filter @stellar-thorn/server keys-report            # table
 *   pnpm --filter @stellar-thorn/server keys-report -- --json  # machine-readable
 *
 * Read-only: it never writes the file, so it is safe to run next to a live
 * server (on Render: the service's Shell tab). It prints the display prefix,
 * name and counts of each key, never the stored hash.
 *
 * Issue one key per pilot developer with `POST /v1/keys {"name": "pilot-…"}`
 * against the server itself; the name is what this report shows.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

type Stored = {
  id: string;
  prefix: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  total: number;
  byDay: Record<string, number>;
  byEndpoint: Record<string, number>;
};

function isStored(v: unknown): v is Stored {
  const k = v as Stored;
  return (
    typeof k?.id === "string" &&
    typeof k.prefix === "string" &&
    typeof k.name === "string" &&
    typeof k.total === "number" &&
    typeof k.byDay === "object" &&
    typeof k.byEndpoint === "object"
  );
}

function lastDays(byDay: Record<string, number>, days: number, today: Date): number {
  let sum = 0;
  for (let i = 0; i < days; i++) {
    const d = new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    sum += byDay[d] ?? 0;
  }
  return sum;
}

const json = process.argv.includes("--json");
const dataDir = resolve(process.env.BARET_DATA_DIR?.trim() || "data");
const file = join(dataDir, "keys.json");

let raw: string;
try {
  raw = readFileSync(file, "utf8");
} catch {
  console.error(`No key store at ${file}. Set BARET_DATA_DIR to the server's data directory.`);
  process.exit(1);
}

const parsed = JSON.parse(raw) as { keys?: unknown[] };
const keys = (parsed.keys ?? []).filter(isStored);
const today = new Date();
const rows = keys
  .map((k) => ({
    name: k.name,
    prefix: k.prefix,
    createdAt: k.createdAt.slice(0, 10),
    lastUsedAt: k.lastUsedAt ? k.lastUsedAt.slice(0, 16).replace("T", " ") : "never",
    revoked: k.revokedAt !== null,
    total: k.total,
    last7Days: lastDays(k.byDay, 7, today),
    last30Days: lastDays(k.byDay, 30, today),
    analyze: k.byEndpoint["POST /v1/analyze"] ?? 0,
  }))
  .sort((a, b) => b.total - a.total);

if (json) {
  console.log(JSON.stringify({ generatedAt: today.toISOString(), keys: rows }, null, 2));
  process.exit(0);
}

console.log(`Baret API key usage, ${today.toISOString().slice(0, 16).replace("T", " ")} UTC (${file})\n`);
if (rows.length === 0) {
  console.log("No keys issued yet.");
  process.exit(0);
}
console.table(
  rows.map((r) => ({
    name: r.name,
    key: `${r.prefix}…`,
    created: r.createdAt,
    "last used (UTC)": r.lastUsedAt,
    status: r.revoked ? "revoked" : "active",
    total: r.total,
    "7 days": r.last7Days,
    "30 days": r.last30Days,
    "POST /v1/analyze": r.analyze,
  })),
);
const active = rows.filter((r) => !r.revoked);
console.log(
  `\n${active.length} active key(s); ${active.filter((r) => r.last7Days > 0).length} used in the last 7 days.`,
);

import type { AnalyzeDeps } from "../application/analyze-transaction.js";
import { AnalyzeValidationError, analyzeTransaction } from "../application/analyze-transaction.js";
import { POLICY_PRESETS } from "../api/policy-schema.js";
import type { AnalyzeRequestBody } from "../domain/policy.js";
import type { Decision } from "../domain/decision.js";
import type { StellarNetwork } from "../config/index.js";
import { getPolicyProfileStore } from "../policy/profiles.js";

export type McpToolDescriptor = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

export type McpToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

export function getMcpToolDescriptors(): McpToolDescriptor[] {
  return [
    {
      name: "baret_analyze",
      description:
        "Analyze a Stellar transaction (classic or Soroban) for safety risks before signing. " +
        "Returns safe/unsafe verdict, risk findings, estimated balance changes, " +
        "human-readable operation summary, and Soroban auth-tree.",
      inputSchema: {
        type: "object",
        properties: {
          transactionXdr: {
            type: "string",
            description: "Base64-encoded Stellar TransactionEnvelope XDR",
          },
          network: {
            type: "string",
            enum: ["testnet", "pubnet"],
            description: "Stellar network the transaction targets",
            default: "testnet",
          },
          userWallet: {
            type: "string",
            description: "Optional wallet G… address for user-specific analysis",
          },
          policy: {
            type: "string",
            enum: POLICY_PRESETS.map((p) => p.id),
            description:
              "Policy preset the verdict is judged against. Defaults to balanced: drains, account takeover and unlimited approvals are blocked.",
            default: "balanced",
          },
        },
        required: ["transactionXdr"],
      },
    },
    {
      name: "baret_health",
      description:
        "Check Baret service health and the configured Stellar network",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "baret_list_profiles",
      description: "List available policy profiles for transaction analysis",
      inputSchema: { type: "object", properties: {} },
    },
  ];
}

export async function handleMcpToolCall(
  toolName: string,
  args: Record<string, unknown>,
  deps: AnalyzeDeps,
): Promise<McpToolResult> {
  try {
    switch (toolName) {
      case "baret_analyze":
        return await handleAnalyze(args, deps);
      case "baret_health":
        return handleHealth(deps);
      case "baret_list_profiles":
        return handleListProfiles();
      default:
        return {
          content: [{ type: "text", text: `Unknown tool: ${toolName}` }],
          isError: true,
        };
    }
  } catch (error) {
    // Do not forward raw internal error text (RPC URLs, library internals)
    // to MCP callers — log it server-side and return a generic message,
    // matching how `/v1/analyze` already handles its unknown-error case.
    console.error("[mcp] tool call failed", { toolName, error });
    return {
      content: [
        { type: "text", text: "Error: unexpected server error while executing this tool." },
      ],
      isError: true,
    };
  }
}

async function handleAnalyze(
  args: Record<string, unknown>,
  deps: AnalyzeDeps,
): Promise<McpToolResult> {
  // An empty policy blocks almost nothing, so the tool used to answer
  // "SAFE" for an account takeover. Judge against a preset; `policyProfile`
  // is the old, never-applied argument name.
  const requested = (args.policy ?? args.policyProfile ?? "balanced") as string;
  const preset = POLICY_PRESETS.find((p) => p.id === requested);
  if (!preset) {
    return {
      content: [
        {
          type: "text",
          text: `Error: unknown policy "${requested}". Use one of: ${POLICY_PRESETS.map((p) => p.id).join(", ")}.`,
        },
      ],
      isError: true,
    };
  }

  const body: AnalyzeRequestBody = {
    network: (args.network as StellarNetwork) ?? deps.config.stellar.network,
    transactionXdr: args.transactionXdr as string,
    userWallet: args.userWallet as string | undefined,
    policy: preset.policy,
  };

  let decision: Decision;
  try {
    decision = await analyzeTransaction(body, deps);
  } catch (e) {
    // Bad XDR or the wrong network is the caller's to fix; say what it is
    // instead of the generic server-error text.
    if (e instanceof AnalyzeValidationError) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
    throw e;
  }

  const summary = formatDecisionForAgent(decision, preset.id);
  return { content: [{ type: "text", text: summary }] };
}

function handleHealth(deps: AnalyzeDeps): McpToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            status: "ok",
            network: deps.config.stellar.network,
            horizonUrl: deps.config.stellar.horizonUrl,
            sorobanRpcUrl: deps.config.stellar.sorobanRpcUrl,
          },
          null,
          2,
        ),
      },
    ],
  };
}

function handleListProfiles(): McpToolResult {
  const store = getPolicyProfileStore();
  const profiles = store.list().map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    ruleCount: p.rules.length,
  }));
  return {
    content: [{ type: "text", text: JSON.stringify(profiles, null, 2) }],
  };
}

function formatDecisionForAgent(decision: Decision, policyId: string): string {
  const parts: string[] = [];

  parts.push(`## Transaction Analysis Result`);
  parts.push(
    `**Verdict**: ${decision.safe ? "ALLOWED" : "BLOCKED"} by the ${policyId} policy${
      decision.safe && decision.riskFindings.length > 0 ? " (read the findings before signing)" : ""
    }`,
  );
  parts.push(`**Confidence**: ${decision.meta.confidence}`);

  if (decision.annotation?.summary) {
    parts.push(`**Summary**: ${decision.annotation.summary.humanReadable}`);
    if (decision.annotation.summary.involvedContracts.length > 0) {
      parts.push(
        `**Contracts**: ${decision.annotation.summary.involvedContracts.join(", ")}`,
      );
    }
    if (decision.annotation.summary.involvedAssets.length > 0) {
      parts.push(
        `**Assets**: ${decision.annotation.summary.involvedAssets.join(", ")}`,
      );
    }
  }

  if (decision.reasons.length > 0) {
    parts.push(`\n### Reasons`);
    for (const r of decision.reasons) parts.push(`- ${r}`);
  }

  if (decision.riskFindings.length > 0) {
    parts.push(`\n### Risk Findings`);
    for (const f of decision.riskFindings) {
      parts.push(`- **[${f.severity.toUpperCase()}]** ${f.code}: ${f.message}`);
    }
  }

  const nativeChanges = decision.estimatedChanges.native.filter(
    (n) => n.deltaStroops != null && n.deltaStroops !== "0",
  );
  if (nativeChanges.length > 0) {
    parts.push(`\n### XLM Changes`);
    for (const n of nativeChanges) {
      const delta = BigInt(n.deltaStroops ?? "0");
      parts.push(
        `- ${n.accountId.slice(0, 8)}…: ${delta > 0n ? "+" : ""}${formatStroopsAsXlm(delta)} XLM`,
      );
    }
  }

  const assetChanges = decision.estimatedChanges.assets.filter(
    (t) => t.delta !== "0",
  );
  if (assetChanges.length > 0) {
    parts.push(`\n### Asset Changes`);
    for (const t of assetChanges) {
      parts.push(
        `- ${t.asset.slice(0, 16)}… on ${t.accountId.slice(0, 8)}…: delta ${t.delta}`,
      );
    }
  }

  if (decision.annotation?.cpiTrace) {
    const cpi = decision.annotation.cpiTrace;
    parts.push(`\n### Soroban Sub-Invocation Trace`);
    parts.push(
      `- Total invocations: ${cpi.totalInvocations}, Max depth: ${cpi.maxDepth}`,
    );
    if (cpi.allContractAddresses.length > 0) {
      parts.push(`- Contracts: ${cpi.allContractAddresses.join(", ")}`);
    }
  }

  parts.push(`\n---`);
  parts.push(
    `Network: ${decision.meta.network} | Version: ${decision.meta.analysisVersion} | At: ${decision.meta.simulatedAt}`,
  );

  return parts.join("\n");
}

function formatStroopsAsXlm(stroops: bigint): string {
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = abs / 10_000_000n;
  const frac = (abs % 10_000_000n).toString().padStart(7, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

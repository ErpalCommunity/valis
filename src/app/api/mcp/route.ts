import { NextRequest, NextResponse } from "next/server";
import { runValisAgent } from "@/lib/agent";

const MCP_TOOLS = [
  {
    name: "token_due_diligence",
    description:
      "Run a grounded Solana token due-diligence memo using CoinGecko Onchain API (security, liquidity, pools, recent trades) with [SRC-N] citations.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Solana ticker (e.g. JUP, BONK) or mint address" },
      },
      required: ["token"],
    },
  },
  {
    name: "why_did_it_move",
    description:
      "Explain why a Solana token moved over the last 24h using CoinGecko 1h OHLCV, order flow, whale trades, and venue depth.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Solana ticker or mint address" },
      },
      required: ["token"],
    },
  },
  {
    name: "price_check_guard",
    description:
      "Compare a live Jupiter swap quote against CoinGecko spot price and return APPROVE or BLOCK if the oracle gap exceeds maxGapPct.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Target Solana token ticker or mint" },
        amountSol: { type: "number", description: "Swap size in SOL (default 1)" },
        maxGapPct: { type: "number", description: "Max allowed oracle gap % (default 1.0)" },
      },
      required: ["token"],
    },
  },
  {
    name: "scout_new_pools",
    description:
      "Screen live new and trending Solana DEX pools against autonomous liquidity, volume, buy-flow, and drawdown rules.",
    inputSchema: {
      type: "object",
      properties: {
        minLiquidityUsd: { type: "number", description: "Minimum pool liquidity in USD (default 25000)" },
        minVolume24hUsd: { type: "number", description: "Minimum 24h volume in USD (default 15000)" },
        minBuyPressurePct: { type: "number", description: "Minimum buy share % (default 48)" },
      },
    },
  },
  {
    name: "treasury_policy_check",
    description:
      "Read live Solana wallet SOL & SPL holdings via RPC, price via CoinGecko API, and audit stablecoin runway & single-asset concentration.",
    inputSchema: {
      type: "object",
      properties: {
        wallet: { type: "string", description: "Solana Mainnet wallet or multisig address" },
      },
    },
  },
];

export async function GET() {
  return NextResponse.json({
    server: "valis-mcp",
    version: "1.0.0",
    protocol: "JSON-RPC 2.0 (Model Context Protocol)",
    attribution: "Data provided by CoinGecko (https://www.coingecko.com)",
    tools: MCP_TOOLS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: { name?: string; arguments?: Record<string, unknown> };
    };
    const id = body?.id ?? 1;
    const method = body?.method;

    if (method === "initialize") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          serverInfo: { name: "valis-mcp", version: "1.0.0" },
          capabilities: { tools: {} },
        },
      });
    }

    if (method === "tools/list") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method === "tools/call") {
      const toolName = body?.params?.name;
      const args = body?.params?.arguments || {};

      let result;
      if (toolName === "token_due_diligence") {
        result = await runValisAgent({
          missionType: "due_diligence",
          target: String(args.token || "JUP"),
        });
      } else if (toolName === "why_did_it_move") {
        result = await runValisAgent({
          missionType: "why_moved",
          target: String(args.token || "BONK"),
        });
      } else if (toolName === "price_check_guard") {
        result = await runValisAgent({
          missionType: "trade_guard",
          target: String(args.token || "WIF"),
          amountSol: Number(args.amountSol || 1),
          maxGapPct: Number(args.maxGapPct || 1.0),
        });
      } else if (toolName === "scout_new_pools") {
        result = await runValisAgent({
          missionType: "pool_scout",
          rules: {
            minLiquidityUsd: args.minLiquidityUsd ? Number(args.minLiquidityUsd) : undefined,
            minVolume24hUsd: args.minVolume24hUsd ? Number(args.minVolume24hUsd) : undefined,
            minBuyPressurePct: args.minBuyPressurePct ? Number(args.minBuyPressurePct) : undefined,
          },
        });
      } else if (toolName === "treasury_policy_check") {
        result = await runValisAgent({
          missionType: "treasury_audit",
          target: args.wallet ? String(args.wallet) : undefined,
        });
      } else {
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${String(toolName)}` },
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
          structuredContent: result,
        },
      });
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unsupported MCP method: ${String(method)}` },
      },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "MCP error";
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32603, message } },
      { status: 500 }
    );
  }
}

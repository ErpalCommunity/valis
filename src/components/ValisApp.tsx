"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  Flame,
  Layers,
  Lock,
  PieChart,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  Wallet,
  XCircle,
  Zap,
} from "lucide-react";
import { ValisLogo } from "./ValisLogo";
import { CoinGeckoBadge } from "./CoinGeckoBadge";
import { useSolanaWallet } from "./SolanaWalletProvider";
import type {
  AgentMissionType,
  AgentRunResponse,
  ScoutDecisionItem,
  ScoutRuleSet,
} from "@/lib/types";

type ActiveTab = "console" | "scout" | "mcp";

const QUICK_TOKENS = [
  {
    symbol: "JUP",
    img: "https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489",
  },
  {
    symbol: "BONK",
    img: "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
  },
  {
    symbol: "WIF",
    img: "https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428",
  },
  {
    symbol: "PYTH",
    img: "https://coin-images.coingecko.com/coins/images/31924/large/pyth.png?1701245725",
  },
  {
    symbol: "RAY",
    img: "https://coin-images.coingecko.com/coins/images/13928/large/PSigc4ie_400x400.jpg?1696513668",
  },
  {
    symbol: "ORCA",
    img: "https://coin-images.coingecko.com/coins/images/17547/large/Orca_Logo.png?1696517083",
  },
  {
    symbol: "JTO",
    img: "https://coin-images.coingecko.com/coins/images/33228/large/jto.png?1701137022",
  },
  {
    symbol: "POPCAT",
    img: "https://coin-images.coingecko.com/coins/images/33760/large/image.jpg?1702964227",
  },
];

const PRESETS: Array<{
  id: string;
  label: string;
  sub: string;
  missionType: AgentMissionType;
  target?: string;
  amountSol?: number;
  prompt: string;
  iconUrl?: string;
}> = [
  {
    id: "dd-jup",
    label: "JUP Audit",
    sub: "Security + Pools",
    missionType: "due_diligence",
    target: "JUP",
    prompt: "Run grounded due-diligence memo on JUP",
    iconUrl: "https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489",
  },
  {
    id: "move-bonk",
    label: "BONK Move",
    sub: "24h OHLCV + Flow",
    missionType: "why_moved",
    target: "BONK",
    prompt: "Why did BONK move over the last 24 hours?",
    iconUrl: "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
  },
  {
    id: "guard-wif",
    label: "WIF Trade-Guard",
    sub: "1 SOL Oracle Check",
    missionType: "trade_guard",
    target: "WIF",
    amountSol: 1,
    prompt: "Price-guard buying 1 SOL of WIF with max 1% oracle gap",
    iconUrl: "https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428",
  },
  {
    id: "scout-pools",
    label: "New Pools",
    sub: "Live Risk Filter",
    missionType: "pool_scout",
    prompt: "Scout new Solana pools against autonomous risk policy",
  },
  {
    id: "treasury",
    label: "Treasury Audit",
    sub: "Runway + Mix",
    missionType: "treasury_audit",
    prompt: "Audit Solana treasury wallet runway and concentration",
    iconUrl: "https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg?1696520989",
  },
];

const MCP_TOOLS_UI = [
  {
    name: "token_due_diligence",
    desc: "Grounded Solana token security, liquidity, pools & flow memo",
    sampleArgs: { token: "JUP" },
  },
  {
    name: "why_did_it_move",
    desc: "24h move attribution using 1h OHLCV, order flow & whale prints",
    sampleArgs: { token: "BONK" },
  },
  {
    name: "price_check_guard",
    desc: "Jupiter swap quote vs CoinGecko spot firewall (APPROVE / BLOCK)",
    sampleArgs: { token: "WIF", amountSol: 1, maxGapPct: 1.0 },
  },
  {
    name: "scout_new_pools",
    desc: "Autonomous screening of new & trending Solana DEX pools",
    sampleArgs: { minLiquidityUsd: 25000, minVolume24hUsd: 15000 },
  },
  {
    name: "treasury_policy_check",
    desc: "Live Solana RPC holdings + CoinGecko USD valuation & runway check",
    sampleArgs: { wallet: "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9" },
  },
];

function fmtUsdCompact(n: number): string {
  if (!Number.isFinite(n)) return "$0";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

function fmtPriceCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "N/A";
  if (n >= 100) return `$${n.toFixed(2)}`;
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.001) return `$${n.toFixed(5)}`;
  return `$${n.toFixed(8)}`;
}

function verdictStyles(verdict: AgentRunResponse["verdict"]) {
  if (verdict === "APPROVE") {
    return { bar: "bg-[#00D084]", text: "text-[#00D084]", bg: "bg-[#0D1E17]" };
  }
  if (verdict === "BLOCK") {
    return { bar: "bg-[#FF3B30]", text: "text-[#FF3B30]", bg: "bg-[#221110]" };
  }
  if (verdict === "CAUTION") {
    return { bar: "bg-[#FFB800]", text: "text-[#FFB800]", bg: "bg-[#211B0C]" };
  }
  return { bar: "bg-[#FF4D00]", text: "text-[#FF4D00]", bg: "bg-[#1F130D]" };
}

function SparklineChart({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const w = 520;
  const h = 84;
  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = h - 8 - ((v - min) / range) * (h - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const isUp = points[points.length - 1] >= points[0];
  const stroke = isUp ? "#00D084" : "#FF3B30";
  const areaPoints = `0,${h} ${coords.join(" ")} ${w},${h}`;

  return (
    <div className="bg-[#121212] p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5F5F0]">
          <TrendingUp className="w-3.5 h-3.5 text-[#FF4D00]" strokeWidth={2.5} />
          <span>24H ONCHAIN PRICE CURVE (1H OHLCV)</span>
        </div>
        <span className="text-[11px] font-mono-tight text-[#8A8A85]">
          {fmtPriceCompact(min)} – {fmtPriceCompact(max)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-24 overflow-visible">
        <polygon points={areaPoints} fill={stroke} fillOpacity="0.12" />
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinejoin="miter"
          points={coords.join(" ")}
        />
      </svg>
    </div>
  );
}

export function ValisApp() {
  const { address, openModal, disconnect, signAndSendSwap } = useSolanaWallet();
  const [tab, setTab] = useState<ActiveTab>("console");

  // Agent Console state
  const [prompt, setPrompt] = useState("Run grounded due-diligence memo on JUP");
  const [activePreset, setActivePreset] = useState<string>("dd-jup");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AgentRunResponse | null>(null);
  const [history, setHistory] = useState<AgentRunResponse[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expandedCite, setExpandedCite] = useState<string | null>("SRC-2");
  const [copiedMemo, setCopiedMemo] = useState(false);

  // Trade-Guard execution state
  const [swapping, setSwapping] = useState(false);
  const [swapSig, setSwapSig] = useState<string | null>(null);
  const [swapErr, setSwapErr] = useState<string | null>(null);

  // Autonomous Scout state
  const [rules, setRules] = useState<ScoutRuleSet>({
    minLiquidityUsd: 25000,
    minVolume24hUsd: 15000,
    minBuyPressurePct: 48,
    maxVolatilityDropPct: 25,
  });
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutItems, setScoutItems] = useState<ScoutDecisionItem[]>([]);
  const [scoutStats, setScoutStats] = useState({ approved: 0, rejected: 0, updatedAt: "" });
  const [autoScan, setAutoScan] = useState(false);
  const [copiedScout, setCopiedScout] = useState(false);

  // MCP Inspector state
  const [selectedMcpTool, setSelectedMcpTool] = useState(MCP_TOOLS_UI[0].name);
  const [mcpArgsText, setMcpArgsText] = useState(
    JSON.stringify(MCP_TOOLS_UI[0].sampleArgs, null, 2)
  );
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpResponse, setMcpResponse] = useState<string | null>(null);
  const [copiedConfig, setCopiedConfig] = useState(false);

  const runMission = useCallback(
    async (payload: {
      prompt?: string;
      missionType?: AgentMissionType;
      target?: string;
      amountSol?: number;
      maxGapPct?: number;
    }) => {
      setLoading(true);
      setError(null);
      setSwapSig(null);
      setSwapErr(null);
      try {
        const res = await fetch("/api/agent/run", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as AgentRunResponse & { error?: string };
        if (!res.ok || data.error) {
          throw new Error(data.error || "Agent run failed");
        }
        setResult(data);
        setHistory((prev) => [data, ...prev.filter((h) => h.runId !== data.runId)].slice(0, 6));
        setExpandedCite(data.trace[1]?.citationId || data.trace[0]?.citationId || null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to run agent");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Auto-run JUP Due Diligence on first paint
  useEffect(() => {
    runMission({
      missionType: "due_diligence",
      target: "JUP",
      prompt: "Run grounded due-diligence memo on JUP",
    });
  }, [runMission]);

  const runScout = useCallback(async () => {
    setScoutLoading(true);
    try {
      const res = await fetch("/api/agent/scout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rules }),
      });
      const data = (await res.json()) as {
        items?: ScoutDecisionItem[];
        approvedCount?: number;
        rejectedCount?: number;
      };
      if (res.ok && data.items) {
        setScoutItems(data.items);
        setScoutStats({
          approved: data.approvedCount ?? 0,
          rejected: data.rejectedCount ?? 0,
          updatedAt: new Date().toLocaleTimeString("en-US", { hour12: false }),
        });
      }
    } finally {
      setScoutLoading(false);
    }
  }, [rules]);

  useEffect(() => {
    if (tab === "scout" && scoutItems.length === 0) {
      runScout();
    }
  }, [tab, scoutItems.length, runScout]);

  useEffect(() => {
    if (!autoScan || tab !== "scout") return;
    const id = setInterval(() => {
      runScout();
    }, 30_000);
    return () => clearInterval(id);
  }, [autoScan, tab, runScout]);

  const handleExecuteTradeGuard = async () => {
    if (!result?.tradeAction || !result.tradeAction.approved) return;
    if (!address) {
      openModal();
      return;
    }
    setSwapping(true);
    setSwapErr(null);
    setSwapSig(null);
    try {
      const res = await fetch("/api/trade/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          quoteResponse: result.tradeAction.rawQuote,
          userPublicKey: address,
        }),
      });
      const data = (await res.json()) as { swapTransaction?: string; error?: string };
      if (!res.ok || !data.swapTransaction) {
        throw new Error(data.error || "Failed to build swap transaction");
      }
      const sig = await signAndSendSwap(data.swapTransaction);
      setSwapSig(sig);
    } catch (e) {
      setSwapErr(e instanceof Error ? e.message : "Swap cancelled or failed");
    } finally {
      setSwapping(false);
    }
  };

  const handleCopyMemo = () => {
    if (!result) return;
    const lines = [
      `# ${result.title}`,
      `Verdict: **${result.verdict}** — ${result.verdictReason}`,
      "",
      ...result.metrics.map((m) => `- ${m.label}: ${m.value} [${m.citationId}]`),
      "",
      ...result.sections.flatMap((s) => [`## ${s.heading}`, ...s.bullets.map((b) => `- ${b}`), ""]),
      "Data provided by CoinGecko (https://www.coingecko.com)",
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 1800);
  };

  const handleCopyScoutBrief = () => {
    const approved = scoutItems.filter((i) => i.decision === "APPROVED");
    const lines = [
      `# valis Autonomous Pool Scout Brief (${scoutStats.updatedAt})`,
      `Approved: ${scoutStats.approved} | Rejected: ${scoutStats.rejected}`,
      "",
      ...approved.map(
        (i) =>
          `- [APPROVED] ${i.symbol} (${i.dex}) · ${fmtPriceCompact(i.priceUsd)} · Liq ${fmtUsdCompact(i.liquidityUsd)} · Vol ${fmtUsdCompact(i.volume24hUsd)} · ${i.buyPressurePct}% buys`
      ),
      "",
      "Data provided by CoinGecko (https://www.coingecko.com)",
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    setCopiedScout(true);
    setTimeout(() => setCopiedScout(false), 1800);
  };

  const handleInvokeMcp = async () => {
    setMcpLoading(true);
    setMcpResponse(null);
    try {
      const parsedArgs = JSON.parse(mcpArgsText || "{}");
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: selectedMcpTool, arguments: parsedArgs },
        }),
      });
      const json = await res.json();
      setMcpResponse(JSON.stringify(json, null, 2));
    } catch (e) {
      setMcpResponse(
        JSON.stringify({ error: e instanceof Error ? e.message : "Invalid JSON arguments" }, null, 2)
      );
    } finally {
      setMcpLoading(false);
    }
  };

  const totalTraceMs = result?.trace.reduce((acc, s) => acc + s.durationMs, 0) ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0A] text-[#F5F5F0]">
      {/* TRANSPARENT HEADER */}
      <header className="relative z-40 bg-transparent">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ValisLogo size={26} />
            <span className="text-lg font-bold tracking-tight text-[#F5F5F0]">valis</span>
            <span className="hidden md:inline-flex items-center gap-1.5 bg-[#121212] px-2.5 py-1 text-[10px] font-mono-tight font-bold uppercase tracking-widest text-[#00D084]">
              <span className="w-1.5 h-1.5 bg-[#00D084] spinner-round inline-block" />
              ONLINE
            </span>
          </div>

          <nav className="flex items-center gap-1">
            {(
              [
                { id: "console", label: "AGENT", icon: Zap },
                { id: "scout", label: "POOL SCOUT", icon: Radio },
                { id: "mcp", label: "MCP API", icon: Cpu },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer ${
                    active
                      ? "bg-[#FF4D00] text-[#0A0A0A]"
                      : "bg-[#121212] text-[#A0A09A] hover:bg-[#1A1A1A] hover:text-[#F5F5F0]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={2.5} />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden lg:block">
              <CoinGeckoBadge compact />
            </div>
            {address ? (
              <button
                type="button"
                onClick={disconnect}
                className="flex items-center gap-2 bg-[#121212] hover:bg-[#1A1A1A] px-3 py-2 text-xs font-mono-tight font-bold text-[#F5F5F0] cursor-pointer"
                title="Disconnect Solana wallet"
              >
                <span className="w-2 h-2 bg-[#00D084] spinner-round inline-block" />
                <span>
                  {address.slice(0, 4)}..{address.slice(-4)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openModal}
                className="flex items-center gap-1.5 bg-[#F5F5F0] hover:bg-[#FFFFFF] text-[#0A0A0A] px-3.5 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>CONNECT</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 pb-10 pt-2">
        {/* ── TAB 1: AGENT CONSOLE ─────────────────────────────────── */}
        {tab === "console" && (
          <div className="space-y-3">
            {/* Quick Token Strip with Original CoinGecko Icons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#121212] text-[10px] font-bold uppercase tracking-widest text-[#8A8A85] shrink-0">
                <Flame className="w-3.5 h-3.5 text-[#FF4D00]" strokeWidth={2.5} />
                <span>1-TAP SCAN</span>
              </div>
              {QUICK_TOKENS.map((t) => (
                <button
                  key={t.symbol}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setActivePreset("");
                    const p = `Run grounded due-diligence memo on ${t.symbol}`;
                    setPrompt(p);
                    runMission({ missionType: "due_diligence", target: t.symbol, prompt: p });
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#121212] hover:bg-[#1A1A1A] text-xs font-bold text-[#D6D6D0] hover:text-[#F5F5F0] transition-colors cursor-pointer shrink-0"
                >
                  <img
                    src={t.img}
                    alt={t.symbol}
                    width={16}
                    height={16}
                    className="w-4 h-4 object-cover shrink-0"
                  />
                  <span>{t.symbol}</span>
                </button>
              ))}
            </div>

            {/* Command Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!prompt.trim()) return;
                setActivePreset("");
                runMission({ prompt: prompt.trim() });
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="flex-1 flex items-center bg-[#121212] px-3.5">
                <Sparkles className="w-4 h-4 text-[#FF4D00] mr-3 shrink-0" strokeWidth={2.5} />
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Type any Solana token, mint, or mission: 'why did BONK move?', 'guard 2 SOL -> WIF'..."
                  className="w-full py-3.5 bg-transparent text-sm font-semibold text-[#F5F5F0] placeholder-[#666660] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3.5 bg-[#FF4D00] hover:bg-[#FF631F] text-[#0A0A0A] text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin spinner-round" strokeWidth={2.5} />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" strokeWidth={2.5} />
                )}
                <span>{loading ? "RUNNING" : "RUN AGENT"}</span>
              </button>
            </form>

            {/* 5 Visual Mission Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {PRESETS.map((p) => {
                const isActive = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setActivePreset(p.id);
                      const target =
                        p.missionType === "treasury_audit" && address ? address : p.target;
                      const effectivePrompt =
                        p.missionType === "treasury_audit" && address
                          ? `Audit connected Solana wallet ${address}`
                          : p.prompt;
                      setPrompt(effectivePrompt);
                      runMission({
                        missionType: p.missionType,
                        target,
                        amountSol: p.amountSol,
                        prompt: effectivePrompt,
                      });
                    }}
                    className={`flex items-center gap-2.5 p-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#F5F5F0] text-[#0A0A0A]"
                        : "bg-[#121212] text-[#F5F5F0] hover:bg-[#1A1A1A]"
                    }`}
                  >
                    {p.iconUrl ? (
                      <img
                        src={p.iconUrl}
                        alt=""
                        width={24}
                        height={24}
                        className="w-6 h-6 object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 bg-[#FF4D00] text-[#0A0A0A] flex items-center justify-center shrink-0">
                        <Radio className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{p.label}</div>
                      <div
                        className={`text-[10px] font-medium truncate ${
                          isActive ? "text-[#0A0A0A]/70" : "text-[#8A8A85]"
                        }`}
                      >
                        {p.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="bg-[#221110] p-4 text-xs font-bold text-[#FF4D00] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                <span>{error}</span>
              </div>
            )}

            {/* Split Workspace: Visual Report (7 cols) + Live Tool Trace & Decision Log (5 cols) */}
            {result && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                {/* LEFT: VISUAL AGENT REPORT */}
                <div className="lg:col-span-7 space-y-3">
                  {/* Verdict Header */}
                  <div className="bg-[#121212] p-5 relative">
                    <div
                      className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                        verdictStyles(result.verdict).bar
                      }`}
                    />
                    <div className="pl-2">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-3">
                          {result.token?.imageUrl ? (
                            <img
                              src={result.token.imageUrl}
                              alt={result.token.symbol}
                              width={34}
                              height={34}
                              className="w-8 h-8 object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 bg-[#1A1A1A] flex items-center justify-center shrink-0">
                              <Zap className="w-4 h-4 text-[#FF4D00]" strokeWidth={2.5} />
                            </div>
                          )}
                          <div>
                            <h1 className="text-lg font-bold tracking-tight text-[#F5F5F0]">
                              {result.title}
                            </h1>
                            {result.token && (
                              <div className="flex items-center gap-2 text-[11px] font-mono-tight text-[#8A8A85]">
                                <span>
                                  {result.token.address.slice(0, 6)}...{result.token.address.slice(-4)}
                                </span>
                                <a
                                  href={result.token.coingeckoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#FF4D00] hover:underline font-bold"
                                >
                                  <span>COINGECKO</span>
                                  <ExternalLink className="w-3 h-3" strokeWidth={2.5} />
                                </a>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono-tight font-bold uppercase tracking-wider ${
                              verdictStyles(result.verdict).bg
                            } ${verdictStyles(result.verdict).text}`}
                          >
                            {result.verdict === "APPROVE" ? (
                              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2.5} />
                            ) : result.verdict === "BLOCK" ? (
                              <ShieldAlert className="w-3.5 h-3.5" strokeWidth={2.5} />
                            ) : (
                              <Activity className="w-3.5 h-3.5" strokeWidth={2.5} />
                            )}
                            <span>{result.verdict}</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyMemo}
                            className="p-2 bg-[#1A1A1A] hover:bg-[#222222] text-[#A0A09A] hover:text-[#F5F5F0] cursor-pointer"
                            title="Copy Markdown brief"
                          >
                            {copiedMemo ? (
                              <Check className="w-3.5 h-3.5 text-[#00D084]" strokeWidth={2.5} />
                            ) : (
                              <Copy className="w-3.5 h-3.5" strokeWidth={2.5} />
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="text-sm font-medium text-[#D6D6D0] leading-snug">
                        {result.verdictReason}
                      </p>
                    </div>
                  </div>

                  {/* 4 Grounded KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {result.metrics.map((m) => (
                      <button
                        key={m.label}
                        type="button"
                        onClick={() => setExpandedCite(m.citationId)}
                        className="bg-[#121212] hover:bg-[#1A1A1A] p-3.5 text-left transition-colors cursor-pointer min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] truncate">
                            {m.label}
                          </span>
                          <span className="text-[10px] font-mono-tight font-bold text-[#FF4D00] whitespace-nowrap shrink-0">
                            [{m.citationId}]
                          </span>
                        </div>
                        <div
                          className={`text-sm sm:text-base font-mono-tight font-bold truncate ${
                            m.tone === "positive"
                              ? "text-[#00D084]"
                              : m.tone === "danger"
                              ? "text-[#FF3B30]"
                              : m.tone === "warning"
                              ? "text-[#FFB800]"
                              : "text-[#F5F5F0]"
                          }`}
                        >
                          {m.value}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* VISUAL: Security Flag Chips (Due Diligence) */}
                  {result.visuals?.securityFlags && result.visuals.securityFlags.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {result.visuals.securityFlags.map((flag) => (
                        <div key={flag.label} className="bg-[#121212] p-3 flex items-center gap-2.5">
                          {flag.status === "pass" ? (
                            <CheckCircle2 className="w-4 h-4 text-[#00D084] shrink-0" strokeWidth={2.5} />
                          ) : flag.status === "warn" ? (
                            <AlertTriangle className="w-4 h-4 text-[#FFB800] shrink-0" strokeWidth={2.5} />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#FF3B30] shrink-0" strokeWidth={2.5} />
                          )}
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase text-[#8A8A85] truncate">
                              {flag.label}
                            </div>
                            <div className="text-xs font-mono-tight font-bold text-[#F5F5F0] truncate">
                              {flag.detail}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* VISUAL: 24h OHLCV Sparkline (Why Moved) */}
                  {result.visuals?.ohlcvClosePoints && result.visuals.ohlcvClosePoints.length > 1 && (
                    <SparklineChart points={result.visuals.ohlcvClosePoints} />
                  )}

                  {/* VISUAL: Buy / Sell Order Flow Bar */}
                  {typeof result.visuals?.buyPressurePct === "number" && (
                    <div className="bg-[#121212] p-4">
                      <div className="flex items-center justify-between text-xs font-bold mb-2">
                        <span className="flex items-center gap-1.5 text-[#00D084]">
                          <BarChart3 className="w-3.5 h-3.5" strokeWidth={2.5} />
                          <span>BUY FLOW {result.visuals.buyPressurePct}%</span>
                        </span>
                        <span className="text-[#FF3B30]">
                          SELL FLOW {100 - result.visuals.buyPressurePct}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-[#FF3B30] flex overflow-hidden">
                        <div
                          className="h-full bg-[#00D084] transition-all duration-300"
                          style={{ width: `${result.visuals.buyPressurePct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* VISUAL: Top Solana DEX Venues */}
                  {result.visuals?.topVenues && result.visuals.topVenues.length > 0 && (
                    <div className="bg-[#121212] p-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5F5F0] mb-3">
                        <Layers className="w-3.5 h-3.5 text-[#FF4D00]" strokeWidth={2.5} />
                        <span>TOP SOLANA DEX VENUES</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {result.visuals.topVenues.map((v, i) => (
                          <div key={i} className="bg-[#1A1A1A] p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-[#F5F5F0] truncate">
                                {v.dex}
                              </span>
                              <span className="text-[10px] font-mono-tight font-bold text-[#00D084]">
                                {v.buyPressurePct}% BUY
                              </span>
                            </div>
                            <div className="text-[11px] font-mono-tight text-[#8A8A85] truncate">
                              {v.pair}
                            </div>
                            <div className="flex items-center justify-between text-xs font-mono-tight font-bold pt-1">
                              <span className="text-[#F5F5F0]">{fmtPriceCompact(v.priceUsd)}</span>
                              <span className="text-[#A0A09A]">{fmtUsdCompact(v.liquidityUsd)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* VISUAL: Treasury Allocation Bar */}
                  {result.visuals?.treasurySlices && result.visuals.treasurySlices.length > 0 && (
                    <div className="bg-[#121212] p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5F5F0]">
                        <PieChart className="w-3.5 h-3.5 text-[#FF4D00]" strokeWidth={2.5} />
                        <span>TREASURY ALLOCATION MIX</span>
                      </div>
                      <div className="w-full h-3 bg-[#1A1A1A] flex overflow-hidden">
                        {result.visuals.treasurySlices.map((s, idx) => {
                          const colors = ["#00D084", "#FF4D00", "#F5F5F0", "#FFB800", "#666660"];
                          return (
                            <div
                              key={s.symbol}
                              style={{
                                width: `${Math.max(2, s.pct)}%`,
                                backgroundColor: colors[idx % colors.length],
                              }}
                              title={`${s.symbol}: ${s.pct}%`}
                            />
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {result.visuals.treasurySlices.map((s, idx) => {
                          const colors = ["#00D084", "#FF4D00", "#F5F5F0", "#FFB800", "#666660"];
                          return (
                            <div key={s.symbol} className="bg-[#1A1A1A] p-2.5 flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 shrink-0"
                                style={{ backgroundColor: colors[idx % colors.length] }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#F5F5F0] truncate">
                                  {s.symbol} · {s.pct}%
                                </div>
                                <div className="text-[10px] font-mono-tight text-[#8A8A85]">
                                  {fmtUsdCompact(s.usdValue)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Trade-Guard Action Block */}
                  {result.tradeAction && (
                    <div className="bg-[#121212] p-5">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2">
                          <Lock className="w-4 h-4 text-[#00D084]" strokeWidth={2.5} />
                          <span className="text-xs font-bold uppercase tracking-widest text-[#F5F5F0]">
                            SOLANA TRADE-GUARD EXECUTION
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-tight text-[#8A8A85]">
                          MAX GAP: {result.tradeAction.maxAllowedGapPct.toFixed(2)}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
                        <div className="bg-[#1A1A1A] p-3">
                          <div className="text-[10px] uppercase text-[#8A8A85] font-bold mb-1">
                            ORDER
                          </div>
                          <div className="text-sm font-mono-tight font-bold text-[#F5F5F0]">
                            {result.tradeAction.amountSol} SOL -&gt; {result.tradeAction.outputSymbol}
                          </div>
                        </div>
                        <div className="bg-[#1A1A1A] p-3">
                          <div className="text-[10px] uppercase text-[#8A8A85] font-bold mb-1">
                            EST. OUTPUT
                          </div>
                          <div className="text-sm font-mono-tight font-bold text-[#00D084]">
                            {result.tradeAction.expectedOutFormatted}
                          </div>
                        </div>
                        <div className="bg-[#1A1A1A] p-3 col-span-2 sm:col-span-1">
                          <div className="text-[10px] uppercase text-[#8A8A85] font-bold mb-1">
                            ROUTE
                          </div>
                          <div className="text-xs font-mono-tight font-bold text-[#D6D6D0] truncate">
                            {result.tradeAction.routeHops.join(" -> ")}
                          </div>
                        </div>
                      </div>

                      {result.tradeAction.approved ? (
                        <button
                          type="button"
                          disabled={swapping}
                          onClick={handleExecuteTradeGuard}
                          className="w-full py-3.5 bg-[#00D084] hover:bg-[#19E095] text-[#0A0A0A] text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {swapping ? (
                            <RefreshCw className="w-4 h-4 animate-spin spinner-round" strokeWidth={2.5} />
                          ) : (
                            <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                          )}
                          <span>
                            {swapping
                              ? "SIGNING IN WALLET..."
                              : address
                              ? `EXECUTE APPROVED SWAP (${result.tradeAction.amountSol} SOL -> ${result.tradeAction.outputSymbol})`
                              : `CONNECT SOLANA WALLET TO EXECUTE`}
                          </span>
                        </button>
                      ) : (
                        <div className="w-full py-3 bg-[#221110] text-center text-xs font-bold uppercase tracking-widest text-[#FF3B30]">
                          EXECUTION BLOCKED BY ORACLE GAP POLICY
                        </div>
                      )}

                      {swapSig && (
                        <div className="mt-3 p-3 bg-[#0D1E17] text-xs font-mono-tight text-[#00D084] flex items-center justify-between gap-2">
                          <span>CONFIRMED ON SOLANA MAINNET</span>
                          <a
                            href={`https://solscan.io/tx/${swapSig}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 underline font-bold"
                          >
                            <span>SOLSCAN</span>
                            <ExternalLink className="w-3 h-3" strokeWidth={2.5} />
                          </a>
                        </div>
                      )}
                      {swapErr && (
                        <div className="mt-3 p-3 bg-[#221110] text-xs font-semibold text-[#FF4D00]">
                          {swapErr}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Short Key Takeaways */}
                  <div className="space-y-2">
                    {result.sections.map((sec) => (
                      <div key={sec.heading} className="bg-[#121212] p-4">
                        <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF4D00] mb-2">
                          {sec.heading}
                        </h2>
                        <ul className="space-y-1.5">
                          {sec.bullets.map((b, idx) => (
                            <li
                              key={idx}
                              className="text-sm text-[#D6D6D0] leading-snug flex items-start gap-2.5"
                            >
                              <span className="w-1.5 h-1.5 bg-[#FF4D00] mt-2 shrink-0" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>

                {/* RIGHT: LIVE TOOL-CALL TRACE + AUTONOMOUS DECISION LOG */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="bg-[#121212] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-[#FF4D00]" strokeWidth={2.5} />
                        <div>
                          <div className="text-xs font-bold uppercase tracking-widest text-[#F5F5F0]">
                            TOOL-CALL TRACE
                          </div>
                          <div className="text-[11px] font-mono-tight text-[#8A8A85]">
                            {result.trace.length} live calls · {totalTraceMs}ms
                          </div>
                        </div>
                      </div>
                      <span className="bg-[#1A1A1A] px-2 py-1 text-[10px] font-mono-tight font-bold text-[#00D084] uppercase">
                        100% CITED
                      </span>
                    </div>

                    <div className="space-y-2">
                      {result.trace.map((step) => {
                        const open = expandedCite === step.citationId;
                        return (
                          <div key={step.citationId} className="bg-[#1A1A1A]">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCite(open ? null : step.citationId)
                              }
                              className="w-full p-3 text-left flex items-start justify-between gap-2 hover:bg-[#222222] transition-colors cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="bg-[#FF4D00] text-[#0A0A0A] px-1.5 py-0.5 text-[10px] font-mono-tight font-bold">
                                    {step.citationId}
                                  </span>
                                  <span className="text-xs font-mono-tight font-bold text-[#F5F5F0] truncate">
                                    {step.tool}
                                  </span>
                                  <span className="text-[10px] font-mono-tight text-[#8A8A85] ml-auto shrink-0">
                                    {step.durationMs}ms
                                  </span>
                                </div>
                                <div className="text-xs font-medium text-[#B8B8B0] line-clamp-2">
                                  {step.summary}
                                </div>
                              </div>
                              {open ? (
                                <ChevronDown className="w-4 h-4 text-[#8A8A85] shrink-0 mt-0.5" strokeWidth={2.5} />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-[#8A8A85] shrink-0 mt-0.5" strokeWidth={2.5} />
                              )}
                            </button>

                            {open && (
                              <div className="px-3 pb-3">
                                <pre className="bg-[#0A0A0A] p-3 text-[11px] font-mono-tight text-[#B8B8B0] overflow-x-auto max-h-56">
                                  {JSON.stringify(step.rawSnippet, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Autonomous Decision Log */}
                  {history.length > 0 && (
                    <div className="bg-[#121212] p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F5F5F0]">
                        <Clock className="w-3.5 h-3.5 text-[#FF4D00]" strokeWidth={2.5} />
                        <span>AGENT DECISION LOG</span>
                      </div>
                      <div className="space-y-1.5">
                        {history.map((item) => {
                          const active = item.runId === result.runId;
                          return (
                            <button
                              key={item.runId}
                              type="button"
                              onClick={() => setResult(item)}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                active
                                  ? "bg-[#222222]"
                                  : "bg-[#1A1A1A] hover:bg-[#222222]"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {item.token?.imageUrl ? (
                                  <img
                                    src={item.token.imageUrl}
                                    alt=""
                                    width={16}
                                    height={16}
                                    className="w-4 h-4 object-cover shrink-0"
                                  />
                                ) : (
                                  <Zap className="w-3.5 h-3.5 text-[#FF4D00] shrink-0" strokeWidth={2.5} />
                                )}
                                <span className="text-xs font-bold text-[#F5F5F0] truncate">
                                  {item.title}
                                </span>
                              </div>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-mono-tight font-bold shrink-0 ${
                                  verdictStyles(item.verdict).bg
                                } ${verdictStyles(item.verdict).text}`}
                              >
                                {item.verdict}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: AUTONOMOUS POOL SCOUT ─────────────────────────── */}
        {tab === "scout" && (
          <div className="space-y-4">
            <div className="bg-[#121212] p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
                <label className="bg-[#1A1A1A] p-2.5 block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] mb-1">
                    MIN LIQUIDITY ($)
                  </span>
                  <input
                    type="number"
                    value={rules.minLiquidityUsd}
                    onChange={(e) =>
                      setRules((r) => ({ ...r, minLiquidityUsd: Number(e.target.value) || 0 }))
                    }
                    className="w-full bg-transparent text-sm font-mono-tight font-bold text-[#F5F5F0] focus:outline-none"
                  />
                </label>
                <label className="bg-[#1A1A1A] p-2.5 block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] mb-1">
                    MIN 24H VOL ($)
                  </span>
                  <input
                    type="number"
                    value={rules.minVolume24hUsd}
                    onChange={(e) =>
                      setRules((r) => ({ ...r, minVolume24hUsd: Number(e.target.value) || 0 }))
                    }
                    className="w-full bg-transparent text-sm font-mono-tight font-bold text-[#F5F5F0] focus:outline-none"
                  />
                </label>
                <label className="bg-[#1A1A1A] p-2.5 block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] mb-1">
                    MIN BUY FLOW (%)
                  </span>
                  <input
                    type="number"
                    value={rules.minBuyPressurePct}
                    onChange={(e) =>
                      setRules((r) => ({ ...r, minBuyPressurePct: Number(e.target.value) || 0 }))
                    }
                    className="w-full bg-transparent text-sm font-mono-tight font-bold text-[#F5F5F0] focus:outline-none"
                  />
                </label>
                <label className="bg-[#1A1A1A] p-2.5 block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] mb-1">
                    MAX 24H DROP (%)
                  </span>
                  <input
                    type="number"
                    value={rules.maxVolatilityDropPct}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        maxVolatilityDropPct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full bg-transparent text-sm font-mono-tight font-bold text-[#F5F5F0] focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={runScout}
                  disabled={scoutLoading}
                  className="px-4 py-3 bg-[#FF4D00] hover:bg-[#FF631F] text-[#0A0A0A] text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 spinner-round ${scoutLoading ? "animate-spin" : ""}`}
                    strokeWidth={2.5}
                  />
                  <span>SCAN POOLS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAutoScan((v) => !v)}
                  className={`px-3.5 py-3 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                    autoScan
                      ? "bg-[#00D084] text-[#0A0A0A]"
                      : "bg-[#1A1A1A] text-[#B8B8B0] hover:bg-[#222222]"
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" strokeWidth={2.5} />
                  <span>{autoScan ? "DAEMON ON (30S)" : "AUTO 30S"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyScoutBrief}
                  className="px-3.5 py-3 bg-[#1A1A1A] hover:bg-[#222222] text-xs font-bold uppercase tracking-wider text-[#F5F5F0] flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedScout ? (
                    <Check className="w-3.5 h-3.5 text-[#00D084]" strokeWidth={2.5} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" strokeWidth={2.5} />
                  )}
                  <span>BRIEF</span>
                </button>
              </div>
            </div>

            {/* Summary Bar */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#121212] p-3.5">
                <div className="text-[10px] font-bold uppercase text-[#8A8A85]">APPROVED</div>
                <div className="text-xl font-mono-tight font-bold text-[#00D084]">
                  {scoutStats.approved}
                </div>
              </div>
              <div className="bg-[#121212] p-3.5">
                <div className="text-[10px] font-bold uppercase text-[#8A8A85]">REJECTED</div>
                <div className="text-xl font-mono-tight font-bold text-[#FF3B30]">
                  {scoutStats.rejected}
                </div>
              </div>
              <div className="bg-[#121212] p-3.5">
                <div className="text-[10px] font-bold uppercase text-[#8A8A85]">LAST SCAN</div>
                <div className="text-xl font-mono-tight font-bold text-[#F5F5F0]">
                  {scoutStats.updatedAt || "--:--:--"}
                </div>
              </div>
            </div>

            {/* Decisions Table */}
            <div className="bg-[#121212] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#1A1A1A] text-[10px] font-bold uppercase tracking-widest text-[#8A8A85]">
                    <th className="py-3 px-4">DECISION</th>
                    <th className="py-3 px-4">TOKEN / VENUE</th>
                    <th className="py-3 px-4 text-right">PRICE</th>
                    <th className="py-3 px-4 text-right">LIQUIDITY</th>
                    <th className="py-3 px-4 text-right">24H VOL</th>
                    <th className="py-3 px-4 text-right">BUY FLOW</th>
                    <th className="py-3 px-4">REASON</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {scoutItems.map((item) => (
                    <tr
                      key={item.poolAddress}
                      onClick={() => {
                        setTab("console");
                        setActivePreset("");
                        const nextPrompt = `Run grounded due-diligence memo on ${item.symbol} (${item.tokenAddress})`;
                        setPrompt(nextPrompt);
                        runMission({
                          missionType: "due_diligence",
                          target: item.tokenAddress || item.symbol,
                          prompt: nextPrompt,
                        });
                      }}
                      className="hover:bg-[#1A1A1A] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono-tight font-bold uppercase ${
                            item.decision === "APPROVED"
                              ? "bg-[#0D1E17] text-[#00D084]"
                              : "bg-[#221110] text-[#FF3B30]"
                          }`}
                        >
                          {item.decision}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.symbol}
                              width={22}
                              height={22}
                              className="w-5 h-5 object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-5 h-5 bg-[#222222] text-[10px] font-bold flex items-center justify-center text-[#F5F5F0] shrink-0">
                              {item.symbol.slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="text-xs font-bold text-[#F5F5F0]">{item.symbol}</div>
                            <div className="text-[10px] font-mono-tight text-[#8A8A85]">
                              {item.dex}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono-tight font-bold text-[#F5F5F0]">
                        {fmtPriceCompact(item.priceUsd)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono-tight text-[#D6D6D0]">
                        {fmtUsdCompact(item.liquidityUsd)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono-tight text-[#D6D6D0]">
                        {fmtUsdCompact(item.volume24hUsd)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono-tight font-bold">
                        <span
                          className={
                            item.buyPressurePct >= rules.minBuyPressurePct
                              ? "text-[#00D084]"
                              : "text-[#FF3B30]"
                          }
                        >
                          {item.buyPressurePct}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#A0A09A] max-w-md">
                        {item.reasons[0]}
                      </td>
                    </tr>
                  ))}
                  {scoutItems.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-xs font-mono-tight text-[#8A8A85]"
                      >
                        {scoutLoading
                          ? "SCREENING LIVE SOLANA POOLS VIA COINGECKO..."
                          : "NO POOLS LOADED YET"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 3: MCP SERVER INSPECTOR ──────────────────────────── */}
        {tab === "mcp" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-3">
              <div className="bg-[#121212] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#FF4D00]">
                    MCP HTTP ENDPOINT (JSON-RPC 2.0)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const snippet = JSON.stringify(
                        {
                          mcpServers: {
                            valis: {
                              transport: "http",
                              url: `${window.location.origin}/api/mcp`,
                            },
                          },
                        },
                        null,
                        2
                      );
                      navigator.clipboard.writeText(snippet);
                      setCopiedConfig(true);
                      setTimeout(() => setCopiedConfig(false), 1800);
                    }}
                    className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#222222] text-[10px] font-bold uppercase text-[#F5F5F0] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedConfig ? (
                      <Check className="w-3 h-3 text-[#00D084]" strokeWidth={2.5} />
                    ) : (
                      <Copy className="w-3 h-3" strokeWidth={2.5} />
                    )}
                    <span>COPY CONFIG</span>
                  </button>
                </div>
                <p className="text-xs text-[#A0A09A] leading-relaxed mb-3">
                  Connect Claude Code, Cursor, or any MCP agent to{" "}
                  <code className="font-mono-tight text-[#F5F5F0]">POST /api/mcp</code>.
                </p>
                <div className="space-y-1.5">
                  {MCP_TOOLS_UI.map((t) => {
                    const active = selectedMcpTool === t.name;
                    return (
                      <button
                        key={t.name}
                        type="button"
                        onClick={() => {
                          setSelectedMcpTool(t.name);
                          setMcpArgsText(JSON.stringify(t.sampleArgs, null, 2));
                          setMcpResponse(null);
                        }}
                        className={`w-full p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? "bg-[#FF4D00] text-[#0A0A0A]"
                            : "bg-[#1A1A1A] text-[#F5F5F0] hover:bg-[#222222]"
                        }`}
                      >
                        <div className="text-xs font-mono-tight font-bold">{t.name}</div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            active ? "text-[#0A0A0A]/80 font-medium" : "text-[#8A8A85]"
                          }`}
                        >
                          {t.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#121212] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-[#F5F5F0]">
                    LIVE JSON-RPC 2.0 TOOL INVOKER
                  </div>
                  <div className="text-[11px] font-mono-tight text-[#8A8A85]">
                    method: tools/call · name: {selectedMcpTool}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={mcpLoading}
                  onClick={handleInvokeMcp}
                  className="px-4 py-2.5 bg-[#FF4D00] hover:bg-[#FF631F] text-[#0A0A0A] text-xs font-bold uppercase tracking-widest flex items-center gap-2 cursor-pointer"
                >
                  {mcpLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin spinner-round" strokeWidth={2.5} />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" strokeWidth={2.5} />
                  )}
                  <span>INVOKE TOOL</span>
                </button>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] mb-1">
                  ARGUMENTS (JSON)
                </div>
                <textarea
                  rows={4}
                  value={mcpArgsText}
                  onChange={(e) => setMcpArgsText(e.target.value)}
                  className="w-full bg-[#0A0A0A] p-3 text-xs font-mono-tight text-[#F5F5F0] focus:outline-none"
                />
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A8A85] mb-1">
                  JSON-RPC RESPONSE
                </div>
                <pre className="bg-[#0A0A0A] p-3 text-[11px] font-mono-tight text-[#00D084] overflow-x-auto whitespace-pre-wrap break-words max-h-[420px]">
                  {mcpResponse ||
                    '// Click "INVOKE TOOL" to execute a live JSON-RPC 2.0 call against /api/mcp'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MINIMAL FOOTER */}
      <footer className="bg-[#0A0A0A] mt-auto">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-[#8A8A85]">
            <ValisLogo size={16} />
            <span className="font-bold text-[#F5F5F0]">valis</span>
            <span>·</span>
            <span>Grounded Autonomous Solana Agent</span>
          </div>
          <CoinGeckoBadge />
        </div>
      </footer>
    </div>
  );
}

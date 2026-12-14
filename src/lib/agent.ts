import {
  fetchCgOnchain,
  fetchSimpleTokenPrices,
  fetchSolSpotPrice,
  formatDexLabel,
  KNOWN_TOKENS,
  resolveTokenQuery,
} from "./coingecko";
import {
  fetchJupiterQuote,
  fetchWalletHoldings,
  isValidSolanaAddress,
  SOL_MINT,
  USDC_MINT,
} from "./solana";
import type {
  AgentMissionType,
  AgentRunResponse,
  AgentToolStep,
  AgentVerdict,
  GroundedMetric,
  MemoSection,
  ScoutDecisionItem,
  ScoutRuleSet,
  TradeGuardAction,
} from "./types";

const STABLE_MINTS = new Set([
  USDC_MINT,
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
]);

// Public active Solana ecosystem treasury wallet used as default demo target when no wallet is provided
export const DEFAULT_TREASURY_WALLET = "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9";

function isAuthorityActive(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const norm = val.trim().toLowerCase();
  if (!norm || norm === "no" || norm === "none" || norm === "false" || norm === "null" || norm === "revoked") {
    return false;
  }
  return true;
}

function cleanImageUrl(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const s = val.trim();
  if (!s.startsWith("http") || s.includes("missing.png")) return null;
  return s;
}

export const DEFAULT_SCOUT_RULES: ScoutRuleSet = {
  minLiquidityUsd: 25_000,
  minVolume24hUsd: 15_000,
  minBuyPressurePct: 48,
  maxVolatilityDropPct: 25,
};

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "N/A";
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `$${n.toFixed(2)}`;
  if (abs >= 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(6)}`;
}

function fmtPrice(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n <= 0) return "N/A";
  if (n >= 100) return `$${n.toFixed(2)}`;
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.001) return `$${n.toFixed(5)}`;
  return `$${n.toFixed(8)}`;
}

function fmtPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "N/A";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

function makeRunId(): string {
  return `valis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface AgentRunInput {
  prompt?: string;
  missionType?: AgentMissionType;
  target?: string;
  amountSol?: number;
  maxGapPct?: number;
  rules?: Partial<ScoutRuleSet>;
}

function extractTokenHint(prompt: string): string {
  const addrMatch = prompt.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/);
  if (addrMatch) return addrMatch[0];

  const upper = prompt.toUpperCase();
  for (const sym of Object.keys(KNOWN_TOKENS)) {
    if (sym === "SOL" && /\bSOLANA\b/.test(upper) && !/\bSOL\b/.test(upper)) continue;
    const re = new RegExp(`\\b${sym}\\b`);
    if (re.test(upper)) return sym;
  }
  const tickerMatch = prompt.match(/\$([A-Za-z0-9]{2,10})/);
  if (tickerMatch) return tickerMatch[1].toUpperCase();
  return "JUP";
}

function extractAmountSol(prompt: string, fallback = 1): number {
  const m = prompt.match(/(\d+(?:\.\d+)?)\s*sol\b/i);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0 && val <= 1000) return val;
  }
  return fallback;
}

function inferMission(input: AgentRunInput): AgentMissionType {
  if (input.missionType) return input.missionType;
  const p = (input.prompt || "").toLowerCase();
  if (/treasury|wallet|runway|squads|dao|rebalance|holdings|portfolio/.test(p)) {
    return "treasury_audit";
  }
  if (/guard|swap|buy|quote|slippage|price check|gap|execute/.test(p)) {
    return "trade_guard";
  }
  if (/why|move|pump|dump|spike|drop|catalyst|rally/.test(p)) {
    return "why_moved";
  }
  if (/scout|new pool|screen|monitor|fresh|launch/.test(p)) {
    return "pool_scout";
  }
  return "due_diligence";
}

interface ParsedPool {
  address: string;
  name: string;
  dex: string;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24h: number | null;
  buys24h: number;
  sells24h: number;
  buyPressurePct: number;
  isBase: boolean;
  createdAt: string | null;
}

function parsePools(
  rawData: unknown,
  tokenAddress: string,
  refPrice: number | null
): ParsedPool[] {
  const list = ((rawData as Record<string, unknown> | null)?.data ?? []) as Array<
    Record<string, unknown>
  >;
  const out: ParsedPool[] = [];
  for (const item of list) {
    const a = (item.attributes ?? {}) as Record<string, unknown>;
    const rels = (item.relationships ?? {}) as Record<
      string,
      { data?: { id?: string } }
    >;
    const baseId = rels?.base_token?.data?.id || "";
    const dexId = rels?.dex?.data?.id || "solana-dex";
    const isBase = baseId === `solana_${tokenAddress}`;
    const priceUsd = Number(
      isBase ? a.base_token_price_usd : a.quote_token_price_usd
    );
    const liquidityUsd = Number(a.reserve_in_usd ?? 0);
    const volume24hUsd = Number(
      (a.volume_usd as Record<string, string> | undefined)?.h24 ?? 0
    );
    const pc24Raw = (a.price_change_percentage as Record<string, string> | undefined)?.h24;
    const priceChange24h = pc24Raw !== undefined && pc24Raw !== null ? Number(pc24Raw) : null;
    const tx24 = (a.transactions as Record<string, { buys?: number; sells?: number }> | undefined)
      ?.h24;
    const buys24h = Number(tx24?.buys ?? 0);
    const sells24h = Number(tx24?.sells ?? 0);
    const totalTx = buys24h + sells24h;
    const buyPressurePct = totalTx > 0 ? Math.round((buys24h / totalTx) * 100) : 50;

    if (!Number.isFinite(priceUsd) || priceUsd <= 0) continue;
    // Filter dead/stale outlier pools
    if (refPrice && refPrice > 0) {
      const dev = Math.abs(priceUsd - refPrice) / refPrice;
      if (dev > 0.15 && volume24hUsd < 500) continue;
    }

    out.push({
      address: String(a.address || ""),
      name: String(a.name || "Pool"),
      dex: formatDexLabel(dexId),
      priceUsd,
      liquidityUsd,
      volume24hUsd,
      priceChange24h: Number.isFinite(priceChange24h) ? priceChange24h : null,
      buys24h,
      sells24h,
      buyPressurePct,
      isBase,
      createdAt: (a.pool_created_at as string) || null,
    });
  }
  return out.sort((x, y) => {
    if (x.isBase !== y.isBase) return x.isBase ? -1 : 1;
    return y.liquidityUsd - x.liquidityUsd;
  });
}

export async function runAutonomousPoolScout(
  customRules?: Partial<ScoutRuleSet>
): Promise<{
  rules: ScoutRuleSet;
  items: ScoutDecisionItem[];
  approvedCount: number;
  rejectedCount: number;
  step: AgentToolStep;
}> {
  const rules: ScoutRuleSet = {
    ...DEFAULT_SCOUT_RULES,
    ...(customRules || {}),
  };

  const endpoint = "/networks/solana/new_pools?include=base_token,dex&page=1";
  const [newRes, trendingRes] = await Promise.all([
    fetchCgOnchain<Record<string, unknown>>(endpoint, 20_000),
    fetchCgOnchain<Record<string, unknown>>(
      "/networks/solana/trending_pools?include=base_token,dex&page=1",
      20_000
    ),
  ]);

  const tokenMap = new Map<string, { symbol: string; name: string; imageUrl: string | null }>();
  for (const res of [newRes.data, trendingRes.data]) {
    const inc = ((res?.included ?? []) as Array<Record<string, unknown>>);
    for (const item of inc) {
      if (item.type === "token" && typeof item.id === "string") {
        const a = (item.attributes ?? {}) as Record<string, unknown>;
        tokenMap.set(item.id, {
          symbol: String(a.symbol || "TOKEN").toUpperCase(),
          name: String(a.name || "Solana Token"),
          imageUrl: (a.image_url as string) || null,
        });
      }
    }
  }

  const seen = new Set<string>();
  const combined = [
    ...(((newRes.data?.data ?? []) as Array<Record<string, unknown>>).slice(0, 10)),
    ...(((trendingRes.data?.data ?? []) as Array<Record<string, unknown>>).slice(0, 8)),
  ];

  const items: ScoutDecisionItem[] = [];
  const nowIso = new Date().toISOString();

  for (const raw of combined) {
    const a = (raw.attributes ?? {}) as Record<string, unknown>;
    const rels = (raw.relationships ?? {}) as Record<string, { data?: { id?: string } }>;
    const poolAddress = String(a.address || "");
    if (!poolAddress || seen.has(poolAddress)) continue;
    seen.add(poolAddress);

    const baseId = rels?.base_token?.data?.id || "";
    const tokenAddress = baseId.replace(/^solana_/, "");
    const dexId = rels?.dex?.data?.id || "solana-dex";
    const tok = tokenMap.get(baseId);
    const symbol = tok?.symbol || String(a.name || "TOKEN").split("/")[0].trim().toUpperCase();
    const name = tok?.name || symbol;
    const known = KNOWN_TOKENS[symbol];
    const imageUrl = cleanImageUrl(tok?.imageUrl) || cleanImageUrl(known?.imageUrl);

    const priceUsd = Number(a.base_token_price_usd ?? 0);
    const liquidityUsd = Number(a.reserve_in_usd ?? 0);
    const volume24hUsd = Number(
      (a.volume_usd as Record<string, string> | undefined)?.h24 ?? 0
    );
    const pc24Raw = (a.price_change_percentage as Record<string, string> | undefined)?.h24;
    const priceChange24h = pc24Raw !== undefined && pc24Raw !== null ? Number(pc24Raw) : null;

    const tx24 = (a.transactions as Record<string, { buys?: number; sells?: number }> | undefined)
      ?.h24;
    const buys = Number(tx24?.buys ?? 0);
    const sells = Number(tx24?.sells ?? 0);
    const buyPressurePct = buys + sells > 0 ? Math.round((buys / (buys + sells)) * 100) : 50;

    const reasons: string[] = [];
    if (liquidityUsd < rules.minLiquidityUsd) {
      reasons.push(
        `Liquidity ${fmtUsd(liquidityUsd)} below policy floor ${fmtUsd(rules.minLiquidityUsd)}`
      );
    }
    if (volume24hUsd < rules.minVolume24hUsd) {
      reasons.push(
        `24h volume ${fmtUsd(volume24hUsd)} below policy floor ${fmtUsd(rules.minVolume24hUsd)}`
      );
    }
    if (buyPressurePct < rules.minBuyPressurePct) {
      reasons.push(
        `Buy flow ${buyPressurePct}% below ${rules.minBuyPressurePct}% threshold (sell pressure)`
      );
    }
    if (priceChange24h !== null && priceChange24h < -Math.abs(rules.maxVolatilityDropPct)) {
      reasons.push(
        `24h drawdown ${fmtPct(priceChange24h)} breaches -${Math.abs(rules.maxVolatilityDropPct)}% cap`
      );
    }

    const decision: "APPROVED" | "REJECTED" = reasons.length === 0 ? "APPROVED" : "REJECTED";
    if (decision === "APPROVED") {
      reasons.push(
        `Passes all 4 rules: ${fmtUsd(liquidityUsd)} liq, ${fmtUsd(volume24hUsd)} 24h vol, ${buyPressurePct}% buy flow`
      );
    }

    items.push({
      poolAddress,
      tokenAddress,
      symbol,
      name,
      imageUrl,
      dex: formatDexLabel(dexId),
      priceUsd: Number.isFinite(priceUsd) ? priceUsd : 0,
      priceChange24h: Number.isFinite(priceChange24h) ? priceChange24h : null,
      liquidityUsd,
      volume24hUsd,
      buyPressurePct,
      decision,
      reasons,
      checkedAt: nowIso,
    });
  }

  // Sort APPROVED first by volume, then REJECTED by liquidity
  items.sort((a, b) => {
    if (a.decision !== b.decision) return a.decision === "APPROVED" ? -1 : 1;
    return b.volume24hUsd - a.volume24hUsd;
  });

  const approvedCount = items.filter((i) => i.decision === "APPROVED").length;
  const rejectedCount = items.length - approvedCount;

  const step: AgentToolStep = {
    citationId: "SRC-1",
    tool: "coingecko_solana_pool_scout",
    provider: "CoinGecko API",
    endpoint: "/onchain/networks/solana/new_pools + trending_pools",
    durationMs: newRes.durationMs + trendingRes.durationMs,
    status: newRes.status === "error" && trendingRes.status === "error" ? "error" : newRes.status,
    summary: `Screened ${items.length} live Solana pools -> ${approvedCount} APPROVED, ${rejectedCount} REJECTED`,
    rawSnippet: {
      screenedPools: items.length,
      approvedCount,
      rejectedCount,
      rules,
      sampleApproved: items.filter((i) => i.decision === "APPROVED").slice(0, 3).map((i) => ({
        symbol: i.symbol,
        dex: i.dex,
        liquidityUsd: Math.round(i.liquidityUsd),
        volume24hUsd: Math.round(i.volume24hUsd),
        buyPressurePct: i.buyPressurePct,
      })),
    },
  };

  return { rules, items, approvedCount, rejectedCount, step };
}

export async function runValisAgent(input: AgentRunInput): Promise<AgentRunResponse> {
  const missionType = inferMission(input);
  const prompt = (input.prompt || "").trim();
  const runId = makeRunId();
  const generatedAt = new Date().toISOString();

  // ── MISSION 4: AUTONOMOUS NEW-POOL SCOUT ───────────────────────────
  if (missionType === "pool_scout") {
    const scout = await runAutonomousPoolScout(input.rules);
    const approved = scout.items.filter((i) => i.decision === "APPROVED");
    const rejected = scout.items.filter((i) => i.decision === "REJECTED");

    const metrics: GroundedMetric[] = [
      { label: "Pools Screened", value: String(scout.items.length), citationId: "SRC-1", tone: "neutral" },
      { label: "Policy Approved", value: String(approved.length), citationId: "SRC-1", tone: approved.length > 0 ? "positive" : "warning" },
      { label: "Auto-Rejected", value: String(rejected.length), citationId: "SRC-1", tone: "danger" },
      { label: "Min Liquidity Floor", value: fmtUsd(scout.rules.minLiquidityUsd), citationId: "SRC-1", tone: "neutral" },
    ];

    const sections: MemoSection[] = [
      {
        heading: "Approved Candidates Passing Policy [SRC-1]",
        bullets:
          approved.length > 0
            ? approved.slice(0, 5).map(
                (i) =>
                  `${i.symbol} on ${i.dex}: ${fmtPrice(i.priceUsd)} · Liquidity ${fmtUsd(i.liquidityUsd)} · 24h Vol ${fmtUsd(i.volume24hUsd)} · ${i.buyPressurePct}% buy flow [SRC-1]`
              )
            : ["No fresh pools currently satisfy all four risk floors. Standing down autonomously [SRC-1]."],
      },
      {
        heading: "Rejected Pools & Risk Reasons [SRC-1]",
        bullets: rejected.slice(0, 5).map(
          (i) => `${i.symbol} (${i.dex}) REJECTED — ${i.reasons.join("; ")} [SRC-1]`
        ),
      },
    ];

    return {
      runId,
      missionType,
      prompt: prompt || "Scout new Solana pools against autonomous liquidity & flow policy",
      title: "Autonomous Solana Pool Scout Brief",
      verdict: approved.length > 0 ? "APPROVE" : "CAUTION",
      verdictReason:
        approved.length > 0
          ? `${approved.length} of ${scout.items.length} live Solana pools cleared all liquidity, volume, buy-flow, and drawdown rules.`
          : `0 of ${scout.items.length} pools cleared all risk rules; agent recommends standing down.`,
      metrics,
      sections,
      trace: [scout.step],
      generatedAt,
    };
  }

  // ── MISSION 5: DAO / WALLET TREASURY POLICY AUDIT ──────────────────
  if (missionType === "treasury_audit") {
    const candidate = (input.target || "").trim() || extractTokenHint(prompt);
    const walletAddress = isValidSolanaAddress(candidate)
      ? candidate
      : DEFAULT_TREASURY_WALLET;

    const holdings = await fetchWalletHoldings(walletAddress);
    const trace: AgentToolStep[] = [
      {
        citationId: "SRC-1",
        tool: "solana_rpc_wallet_holdings",
        provider: "Solana RPC",
        endpoint: `getBalance + getParsedTokenAccountsByOwner (${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)})`,
        durationMs: holdings.durationMs,
        status: "ok",
        summary: `Read ${holdings.sol.toFixed(3)} SOL and ${holdings.tokens.length} SPL token accounts from Solana Mainnet`,
        rawSnippet: {
          wallet: walletAddress,
          solBalance: Number(holdings.sol.toFixed(4)),
          splAccountCount: holdings.tokens.length,
        },
      },
    ];

    const mintsToPrice = [SOL_MINT, ...holdings.tokens.map((t) => t.mint)].slice(0, 25);
    const [solSpot, tokenPrices] = await Promise.all([
      fetchSolSpotPrice(),
      fetchSimpleTokenPrices(mintsToPrice),
    ]);

    trace.push({
      citationId: "SRC-2",
      tool: "coingecko_token_prices",
      provider: "CoinGecko API",
      endpoint: `/onchain/simple/networks/solana/token_price (${mintsToPrice.length} mints)`,
      durationMs: Math.max(solSpot.durationMs, tokenPrices.durationMs),
      status: "ok",
      summary: `Priced SOL at ${fmtPrice(solSpot.price)} and ${Object.keys(tokenPrices.prices).length} SPL mints in USD`,
      rawSnippet: {
        solPriceUsd: solSpot.price,
        pricedMints: Object.keys(tokenPrices.prices).length,
      },
    });

    const knownByMint = new Map(
      Object.values(KNOWN_TOKENS).map((t) => [t.address, t])
    );

    const positions: Array<{
      symbol: string;
      mint: string;
      amount: number;
      usdValue: number;
      isStable: boolean;
    }> = [];

    const solPrice = tokenPrices.prices[SOL_MINT] || solSpot.price;
    if (holdings.sol > 0) {
      positions.push({
        symbol: "SOL",
        mint: SOL_MINT,
        amount: holdings.sol,
        usdValue: holdings.sol * solPrice,
        isStable: false,
      });
    }

    for (const t of holdings.tokens) {
      const p = STABLE_MINTS.has(t.mint) ? 1 : tokenPrices.prices[t.mint] || 0;
      const usdValue = t.uiAmount * p;
      if (usdValue < 1) continue;
      const known = knownByMint.get(t.mint);
      positions.push({
        symbol: known?.symbol || `${t.mint.slice(0, 4)}..${t.mint.slice(-3)}`,
        mint: t.mint,
        amount: t.uiAmount,
        usdValue,
        isStable: STABLE_MINTS.has(t.mint),
      });
    }

    positions.sort((a, b) => b.usdValue - a.usdValue);
    const totalUsd = positions.reduce((acc, p) => acc + p.usdValue, 0);
    const stableUsd = positions
      .filter((p) => p.isStable)
      .reduce((acc, p) => acc + p.usdValue, 0);
    const stableSharePct = totalUsd > 0 ? (stableUsd / totalUsd) * 100 : 0;
    const topAsset = positions[0] || null;
    const topConcentrationPct =
      totalUsd > 0 && topAsset ? (topAsset.usdValue / totalUsd) * 100 : 0;

    const breaches: string[] = [];
    if (stableSharePct < 25) {
      breaches.push(
        `Stablecoin buffer is ${stableSharePct.toFixed(1)}% (policy floor: 25.0%)`
      );
    }
    if (topConcentrationPct > 55 && topAsset && !topAsset.isStable) {
      breaches.push(
        `Single volatile asset ${topAsset.symbol} represents ${topConcentrationPct.toFixed(1)}% of treasury (policy cap: 55.0%)`
      );
    }

    const verdict: AgentVerdict =
      totalUsd === 0 ? "INFO" : breaches.length === 0 ? "APPROVE" : breaches.length === 1 ? "CAUTION" : "BLOCK";

    const rebalanceUsd =
      totalUsd > 0 && stableSharePct < 25
        ? Math.max(0, totalUsd * 0.25 - stableUsd)
        : 0;

    return {
      runId,
      missionType,
      prompt: prompt || `Audit Solana treasury wallet ${walletAddress}`,
      title: `Treasury Policy Audit · ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`,
      verdict,
      verdictReason:
        totalUsd === 0
          ? "Wallet holds negligible priced balance on Solana Mainnet."
          : breaches.length === 0
          ? "Treasury complies with both stablecoin runway (>=25%) and single-asset concentration (<=55%) policies."
          : `Policy breach detected: ${breaches.join(" · ")}.`,
      metrics: [
        { label: "Treasury NAV", value: fmtUsd(totalUsd), citationId: "SRC-2", tone: "neutral" },
        {
          label: "Stable Runway",
          value: `${stableSharePct.toFixed(1)}%`,
          citationId: "SRC-2",
          tone: stableSharePct >= 25 ? "positive" : "warning",
        },
        {
          label: "Top Weight",
          value: topAsset ? `${topAsset.symbol} ${topConcentrationPct.toFixed(0)}%` : "N/A",
          citationId: "SRC-1",
          tone: topConcentrationPct > 55 && !topAsset?.isStable ? "danger" : "neutral",
        },
        {
          label: "Positions",
          value: String(positions.length),
          citationId: "SRC-1",
          tone: "neutral",
        },
      ],
      sections: [
        {
          heading: "Top Holdings Breakdown [SRC-1][SRC-2]",
          bullets:
            positions.length > 0
              ? positions.slice(0, 6).map(
                  (p) =>
                    `${p.symbol}: ${p.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} (${fmtUsd(p.usdValue)}, ${totalUsd > 0 ? ((p.usdValue / totalUsd) * 100).toFixed(1) : "0.0"}%) [SRC-1][SRC-2]`
                )
              : ["No priced SPL or SOL balances found on Solana Mainnet [SRC-1]."],
        },
        {
          heading: "Draft Rebalance Proposal [SRC-2]",
          bullets:
            rebalanceUsd > 0 && topAsset
              ? [
                  `Trim ${fmtUsd(rebalanceUsd)} of ${topAsset.symbol} into USDC via Jupiter TWAP to restore a 25.0% stablecoin buffer [SRC-2].`,
                  `Queue multisig proposal in Squads v4 with 50 bps slippage cap and CoinGecko spot oracle guard [SRC-2].`,
                ]
              : [
                  "No rebalance transaction required — current allocation is within treasury policy bounds [SRC-2].",
                ],
        },
      ],
      trace,
      generatedAt,
    };
  }

  // ── TOKEN-BASED MISSIONS (due_diligence, why_moved, trade_guard) ───
  const rawQuery = (input.target || "").trim() || extractTokenHint(prompt);
  const resolved = await resolveTokenQuery(rawQuery);
  const token = resolved.token || KNOWN_TOKENS.JUP;
  const trace: AgentToolStep[] = [
    {
      citationId: "SRC-1",
      tool: "coingecko_resolve_token",
      provider: "CoinGecko API",
      endpoint: resolved.endpoint,
      durationMs: resolved.durationMs,
      status: resolved.token ? "ok" : "fallback",
      summary: `Resolved ${token.symbol} (${token.name}) -> ${token.address.slice(0, 6)}...${token.address.slice(-4)}`,
      rawSnippet: {
        symbol: token.symbol,
        name: token.name,
        address: token.address,
      },
    },
  ];

  // Fetch CoinGecko token detail, info/security, and top pools in parallel
  const [tokenRes, infoRes, poolsRes] = await Promise.all([
    fetchCgOnchain<Record<string, unknown>>(
      `/networks/solana/tokens/${encodeURIComponent(token.address)}`,
      20_000
    ),
    fetchCgOnchain<Record<string, unknown>>(
      `/networks/solana/tokens/${encodeURIComponent(token.address)}/info`,
      60_000
    ),
    fetchCgOnchain<Record<string, unknown>>(
      `/networks/solana/tokens/${encodeURIComponent(token.address)}/pools?page=1`,
      20_000
    ),
  ]);

  const tokenAttrs = (
    (tokenRes.data?.data as Record<string, unknown> | undefined)?.attributes ?? {}
  ) as Record<string, unknown>;
  const infoAttrs = (
    (infoRes.data?.data as Record<string, unknown> | undefined)?.attributes ?? {}
  ) as Record<string, unknown>;

  const cgSpotPrice = Number(tokenAttrs.price_usd ?? 0);
  const fdvUsd = Number(tokenAttrs.fdv_usd ?? 0);
  const marketCapUsd = Number(tokenAttrs.market_cap_usd ?? 0);
  const totalReserveUsd = Number(tokenAttrs.total_reserve_in_usd ?? 0);
  const vol24hUsd = Number(
    (tokenAttrs.volume_usd as Record<string, string> | undefined)?.h24 ?? 0
  );
  const decimals = Number(tokenAttrs.decimals ?? 6);
  const gtScore =
    infoAttrs.gt_score !== undefined && infoAttrs.gt_score !== null
      ? Number(infoAttrs.gt_score)
      : null;
  const holdersCount =
    (infoAttrs.holders as { count?: number } | undefined)?.count ?? null;
  const top10PctRaw = (
    infoAttrs.holders as
      | { distribution_percentage?: { top_10?: string } }
      | undefined
  )?.distribution_percentage?.top_10;
  const top10Pct = top10PctRaw !== undefined ? Number(top10PctRaw) : null;
  const mintAuthorityRaw = (infoAttrs.mint_authority as string | null | undefined) ?? null;
  const freezeAuthorityRaw = (infoAttrs.freeze_authority as string | null | undefined) ?? null;
  const mintAuthorityActive = isAuthorityActive(mintAuthorityRaw);
  const freezeAuthorityActive = isAuthorityActive(freezeAuthorityRaw);

  const parsedPools = parsePools(poolsRes.data, token.address, cgSpotPrice > 0 ? cgSpotPrice : null);
  const topPool = parsedPools[0] || null;
  const spotPrice = cgSpotPrice > 0 ? cgSpotPrice : topPool?.priceUsd || 0;
  const effectiveImage =
    cleanImageUrl(token.imageUrl) ||
    cleanImageUrl(tokenAttrs.image_url) ||
    cleanImageUrl(infoAttrs.image_url);

  trace.push({
    citationId: "SRC-2",
    tool: "coingecko_token_and_security",
    provider: "CoinGecko API",
    endpoint: `/onchain/networks/solana/tokens/${token.address.slice(0, 6)}... + /info`,
    durationMs: Math.max(tokenRes.durationMs, infoRes.durationMs),
    status: tokenRes.status,
    summary: `Spot ${fmtPrice(spotPrice)} · Reserve ${fmtUsd(totalReserveUsd)} · 24h Vol ${fmtUsd(vol24hUsd)}${gtScore !== null ? ` · GT Score ${Math.round(gtScore)}/100` : ""}`,
    rawSnippet: {
      priceUsd: spotPrice,
      fdvUsd: Math.round(fdvUsd),
      marketCapUsd: Math.round(marketCapUsd),
      totalReserveUsd: Math.round(totalReserveUsd),
      volume24hUsd: Math.round(vol24hUsd),
      gtScore,
      holdersCount,
      top10HolderPct: top10Pct,
      mintAuthority: mintAuthorityActive ? mintAuthorityRaw : "revoked",
      freezeAuthority: freezeAuthorityActive ? freezeAuthorityRaw : "revoked",
    },
  });

  trace.push({
    citationId: "SRC-3",
    tool: "coingecko_token_pools",
    provider: "CoinGecko API",
    endpoint: `/onchain/networks/solana/tokens/${token.address.slice(0, 6)}.../pools`,
    durationMs: poolsRes.durationMs,
    status: poolsRes.status,
    summary: `Indexed ${parsedPools.length} valid Solana pools (top: ${topPool ? `${topPool.dex} ${fmtUsd(topPool.liquidityUsd)}` : "none"})`,
    rawSnippet: {
      validPools: parsedPools.length,
      topPools: parsedPools.slice(0, 4).map((p) => ({
        dex: p.dex,
        pair: p.name,
        priceUsd: p.priceUsd,
        liquidityUsd: Math.round(p.liquidityUsd),
        volume24hUsd: Math.round(p.volume24hUsd),
        buyPressurePct: p.buyPressurePct,
      })),
    },
  });

  const tokenMeta = {
    symbol: token.symbol,
    name: token.name,
    address: token.address,
    imageUrl: effectiveImage,
    coingeckoUrl: `https://www.geckoterminal.com/solana/tokens/${token.address}`,
  };

  // ── MISSION 3: AGENT TRADE-GUARD (PRICE GAP FIREWALL) ──────────────
  if (missionType === "trade_guard") {
    const amountSol = input.amountSol && input.amountSol > 0 ? input.amountSol : extractAmountSol(prompt, 1);
    const maxAllowedGapPct =
      input.maxGapPct && input.maxGapPct > 0 ? input.maxGapPct : 1.0;

    // Prevent SOL -> SOL self-swap; if user passed SOL, guard JUP instead
    const outToken = token.address === SOL_MINT ? KNOWN_TOKENS.JUP : token;
    const outDecimals = token.address === SOL_MINT ? 6 : decimals;
    const outSpot =
      token.address === SOL_MINT
        ? (await fetchSimpleTokenPrices([KNOWN_TOKENS.JUP.address])).prices[KNOWN_TOKENS.JUP.address] || 0.5
        : spotPrice;

    const amountLamports = String(Math.max(10_000, Math.round(amountSol * 1_000_000_000)));
    const [solSpot, jupRes] = await Promise.all([
      fetchSolSpotPrice(),
      fetchJupiterQuote(SOL_MINT, outToken.address, amountLamports, 50),
    ]);

    trace.push({
      citationId: "SRC-4",
      tool: "jupiter_swap_quote",
      provider: "Jupiter Routing",
      endpoint: jupRes.endpoint,
      durationMs: jupRes.durationMs,
      status: jupRes.quote ? "ok" : "error",
      summary: jupRes.quote
        ? `Quoted ${amountSol} SOL -> ${(Number(jupRes.quote.outAmount) / 10 ** outDecimals).toFixed(2)} ${outToken.symbol} (impact ${(Number(jupRes.quote.priceImpactPct || 0) * 100).toFixed(2)}%)`
        : "Jupiter quote unavailable for this route",
      rawSnippet: {
        amountSol,
        solSpotUsd: solSpot.price,
        outAmountAtomic: jupRes.quote?.outAmount ?? null,
        priceImpactPct: jupRes.quote?.priceImpactPct ?? null,
        hops: (jupRes.quote?.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean),
      },
    });

    if (!jupRes.quote || outSpot <= 0) {
      return {
        runId,
        missionType,
        prompt: prompt || `Guard ${amountSol} SOL -> ${outToken.symbol} trade`,
        title: `Trade-Guard Firewall · ${amountSol} SOL -> ${outToken.symbol}`,
        verdict: "BLOCK",
        verdictReason:
          "Blocked autonomously: could not verify both CoinGecko spot oracle and Jupiter live route.",
        token: {
          ...tokenMeta,
          symbol: outToken.symbol,
          name: outToken.name,
          address: outToken.address,
          imageUrl: outToken.imageUrl || effectiveImage,
        },
        metrics: [
          { label: "CoinGecko Spot", value: fmtPrice(outSpot), citationId: "SRC-2" },
          { label: "Order Size", value: `${amountSol} SOL`, citationId: "SRC-4" },
          { label: "Policy Max Gap", value: `${maxAllowedGapPct.toFixed(2)}%`, citationId: "SRC-4" },
          { label: "Firewall Action", value: "BLOCKED", citationId: "SRC-4", tone: "danger" },
        ],
        sections: [
          {
            heading: "Firewall Decision [SRC-2][SRC-4]",
            bullets: [
              "Execution halted because a verified Jupiter quote or CoinGecko reference price was missing [SRC-4].",
            ],
          },
        ],
        trace,
        tradeAction: null,
        generatedAt,
      };
    }

    const outUi = Number(jupRes.quote.outAmount) / 10 ** outDecimals;
    const inputUsd = amountSol * solSpot.price;
    const effectiveSwapPriceUsd = outUi > 0 ? inputUsd / outUi : 0;
    const gapPct =
      outSpot > 0 ? ((effectiveSwapPriceUsd - outSpot) / outSpot) * 100 : 0;
    const absGapPct = Math.abs(gapPct);
    const gapBps = Math.round(absGapPct * 100);
    const priceImpactPct = Math.abs(Number(jupRes.quote.priceImpactPct || 0) * 100);
    const routeHops = (jupRes.quote.routePlan || [])
      .map((r) => r.swapInfo?.label || "Solana DEX")
      .filter(Boolean);

    const approved = absGapPct <= maxAllowedGapPct && priceImpactPct <= 2.5;
    const verdict: AgentVerdict = approved ? "APPROVE" : "BLOCK";

    const tradeAction: TradeGuardAction = {
      approved,
      side: "buy",
      inputSymbol: "SOL",
      outputSymbol: outToken.symbol,
      outputMint: outToken.address,
      outputImageUrl: outToken.imageUrl || effectiveImage,
      amountSol,
      expectedOutFormatted: `${outUi.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${outToken.symbol}`,
      coingeckoSpotUsd: outSpot,
      effectiveSwapPriceUsd,
      gapPct: Number(gapPct.toFixed(2)),
      gapBps,
      maxAllowedGapPct,
      priceImpactPct: Number(priceImpactPct.toFixed(3)),
      routeHops: routeHops.length > 0 ? routeHops : ["Jupiter Router"],
      rawQuote: jupRes.quote as unknown as Record<string, unknown>,
    };

    return {
      runId,
      missionType,
      prompt: prompt || `Price-guard ${amountSol} SOL -> ${outToken.symbol} (max ${maxAllowedGapPct}% gap)`,
      title: `Trade-Guard Firewall · ${amountSol} SOL -> ${outToken.symbol}`,
      verdict,
      verdictReason: approved
        ? `Execution APPROVED: Jupiter fill (${fmtPrice(effectiveSwapPriceUsd)}) is within ${absGapPct.toFixed(2)}% (${gapBps} bps) of CoinGecko spot (${fmtPrice(outSpot)}), below the ${maxAllowedGapPct.toFixed(2)}% policy cap.`
        : `Execution BLOCKED: ${absGapPct.toFixed(2)}% (${gapBps} bps) oracle gap or ${priceImpactPct.toFixed(2)}% price impact exceeds policy ceiling (${maxAllowedGapPct.toFixed(2)}%).`,
      token: {
        ...tokenMeta,
        symbol: outToken.symbol,
        name: outToken.name,
        address: outToken.address,
        imageUrl: outToken.imageUrl || effectiveImage,
      },
      metrics: [
        { label: "CG Spot", value: fmtPrice(outSpot), citationId: "SRC-2" },
        { label: "Jupiter Fill", value: fmtPrice(effectiveSwapPriceUsd), citationId: "SRC-4" },
        {
          label: "Oracle Gap",
          value: `${gapPct >= 0 ? "+" : ""}${gapPct.toFixed(2)}%`,
          citationId: "SRC-4",
          tone: approved ? "positive" : "danger",
        },
        {
          label: "Est. Output",
          value: tradeAction.expectedOutFormatted,
          citationId: "SRC-4",
          tone: "neutral",
        },
      ],
      sections: [
        {
          heading: "Pre-Execution Policy Check [SRC-2][SRC-4]",
          bullets: [
            `Input notional: ${amountSol} SOL (${fmtUsd(inputUsd)} at ${fmtPrice(solSpot.price)}/SOL) [SRC-4].`,
            `CoinGecko reference price: ${fmtPrice(outSpot)} vs effective Jupiter execution: ${fmtPrice(effectiveSwapPriceUsd)} [SRC-2][SRC-4].`,
            `Route hops: ${tradeAction.routeHops.join(" -> ")} · Price impact: ${priceImpactPct.toFixed(3)}% [SRC-4].`,
            approved
              ? `Trade-Guard cleared. You may sign and broadcast the Solana Mainnet swap directly below [SRC-4].`
              : `Trade-Guard locked execution to protect against stale quotes or thin liquidity [SRC-4].`,
          ],
        },
      ],
      trace,
      tradeAction,
      generatedAt,
    };
  }

  // Fetch recent trades (and OHLCV for why_moved) on the primary pool
  const tradesPromise = topPool
    ? fetchCgOnchain<Record<string, unknown>>(
        `/networks/solana/pools/${encodeURIComponent(topPool.address)}/trades`,
        15_000
      )
    : Promise.resolve({ data: null, durationMs: 1, status: "fallback" as const });

  const ohlcvPromise =
    missionType === "why_moved" && topPool
      ? fetchCgOnchain<Record<string, unknown>>(
          `/networks/solana/pools/${encodeURIComponent(topPool.address)}/ohlcv/hour?aggregate=1&limit=24`,
          30_000
        )
      : Promise.resolve({ data: null, durationMs: 1, status: "fallback" as const });

  const [tradesRes, ohlcvRes] = await Promise.all([tradesPromise, ohlcvPromise]);

  const rawTrades = ((tradesRes.data?.data ?? []) as Array<Record<string, unknown>>);
  let recentBuyVol = 0;
  let recentSellVol = 0;
  let largestTradeUsd = 0;
  let largestTradeKind = "buy";
  for (const t of rawTrades) {
    const a = (t.attributes ?? {}) as Record<string, unknown>;
    const vol = Number(a.volume_in_usd ?? 0);
    const kind = String(a.kind || "buy");
    if (kind === "buy") recentBuyVol += vol;
    else recentSellVol += vol;
    if (vol > largestTradeUsd) {
      largestTradeUsd = vol;
      largestTradeKind = kind;
    }
  }
  const recentTotalVol = recentBuyVol + recentSellVol;
  const recentBuyPct =
    recentTotalVol > 0 ? Math.round((recentBuyVol / recentTotalVol) * 100) : topPool?.buyPressurePct ?? 50;

  trace.push({
    citationId: "SRC-4",
    tool: "coingecko_pool_trades",
    provider: "CoinGecko API",
    endpoint: topPool
      ? `/onchain/networks/solana/pools/${topPool.address.slice(0, 6)}.../trades`
      : "/onchain/networks/solana/pools/trades",
    durationMs: tradesRes.durationMs,
    status: tradesRes.status,
    summary: `Analyzed ${rawTrades.length} recent onchain swaps · ${recentBuyPct}% buy volume · max fill ${fmtUsd(largestTradeUsd)}`,
    rawSnippet: {
      tradesAnalyzed: rawTrades.length,
      recentBuyUsd: Math.round(recentBuyVol),
      recentSellUsd: Math.round(recentSellVol),
      recentBuyPct,
      largestTradeUsd: Math.round(largestTradeUsd),
      largestTradeKind,
    },
  });

  // ── MISSION 2: "WHY DID IT MOVE?" ANALYST ──────────────────────────
  if (missionType === "why_moved") {
    const ohlcvList = (
      (
        (ohlcvRes.data?.data as Record<string, unknown> | undefined)?.attributes as
          | Record<string, unknown>
          | undefined
      )?.ohlcv_list ?? []
    ) as Array<[number, number, number, number, number, number]>;

    let high24 = 0;
    let low24 = Infinity;
    let open24 = 0;
    let close24 = spotPrice;
    if (ohlcvList.length > 0) {
      // GeckoTerminal returns newest first
      close24 = ohlcvList[0][4];
      open24 = ohlcvList[ohlcvList.length - 1][1];
      for (const c of ohlcvList) {
        if (c[2] > high24) high24 = c[2];
        if (c[3] < low24) low24 = c[3];
      }
    }
    const change24h =
      topPool?.priceChange24h ?? (open24 > 0 ? ((close24 - open24) / open24) * 100 : 0);
    const rangePct = low24 > 0 && low24 < Infinity ? ((high24 - low24) / low24) * 100 : 0;
    const turnover = totalReserveUsd > 0 ? vol24hUsd / totalReserveUsd : 0;

    trace.push({
      citationId: "SRC-5",
      tool: "coingecko_pool_ohlcv_1h",
      provider: "CoinGecko API",
      endpoint: topPool
        ? `/onchain/networks/solana/pools/${topPool.address.slice(0, 6)}.../ohlcv/hour?limit=24`
        : "/onchain/networks/solana/pools/ohlcv",
      durationMs: ohlcvRes.durationMs,
      status: ohlcvRes.status,
      summary: `Fetched ${ohlcvList.length} hourly candles · 24h range ${fmtPrice(low24 === Infinity ? spotPrice : low24)} - ${fmtPrice(high24 || spotPrice)} (${rangePct.toFixed(1)}% band)`,
      rawSnippet: {
        candles: ohlcvList.length,
        open24,
        high24,
        low24: low24 === Infinity ? null : low24,
        close24,
        change24hPct: Number(change24h.toFixed(2)),
        turnoverRatio: Number(turnover.toFixed(2)),
      },
    });

    const direction =
      change24h >= 3 ? "upward impulse" : change24h <= -3 ? "downside distribution" : "range-bound consolidation";
    const flowDriver =
      recentBuyPct >= 56
        ? "net aggressive buying"
        : recentBuyPct <= 44
        ? "net sell-side pressure"
        : "balanced two-way flow";

    const verdict: AgentVerdict =
      change24h >= 3 && recentBuyPct >= 52
        ? "APPROVE"
        : change24h <= -8 || recentBuyPct <= 38
        ? "CAUTION"
        : "INFO";

    return {
      runId,
      missionType,
      prompt: prompt || `Why did ${token.symbol} move over the last 24 hours?`,
      title: `Move Attribution · ${token.symbol} (${fmtPct(change24h)} 24h)`,
      verdict,
      verdictReason: `${token.symbol} moved ${fmtPct(change24h)} in 24h on ${flowDriver} (${recentBuyPct}% buy flow) and ${turnover.toFixed(2)}x liquidity turnover across ${parsedPools.length} Solana venues.`,
      token: tokenMeta,
      metrics: [
        { label: "Spot Price", value: fmtPrice(spotPrice), citationId: "SRC-2" },
        {
          label: "24h Change",
          value: fmtPct(change24h),
          citationId: "SRC-5",
          tone: change24h >= 0 ? "positive" : "danger",
        },
        {
          label: "Recent Buy Flow",
          value: `${recentBuyPct}%`,
          citationId: "SRC-4",
          tone: recentBuyPct >= 55 ? "positive" : recentBuyPct <= 45 ? "danger" : "neutral",
        },
        {
          label: "24h Vol / Liq",
          value: `${turnover.toFixed(2)}x`,
          citationId: "SRC-2",
          tone: turnover >= 1.5 ? "warning" : "neutral",
        },
      ],
      sections: [
        {
          heading: "Primary Price Drivers [SRC-4][SRC-5]",
          bullets: [
            `Regime: ${direction} (${fmtPct(change24h)}) inside a ${rangePct.toFixed(1)}% intraday band from ${fmtPrice(low24 === Infinity ? spotPrice : low24)} to ${fmtPrice(high24 || spotPrice)} [SRC-5].`,
            `Order flow: ${fmtUsd(recentBuyVol)} buys vs ${fmtUsd(recentSellVol)} sells (${recentBuyPct}% buy share) across the latest ${rawTrades.length} prints [SRC-4].`,
            `Whale footprint: largest single swap was a ${fmtUsd(largestTradeUsd)} ${largestTradeKind.toUpperCase()} on ${topPool?.dex || "Solana DEX"} [SRC-3][SRC-4].`,
          ],
        },
        {
          heading: "Venue Liquidity & Depth Context [SRC-2][SRC-3]",
          bullets: [
            `Total onchain reserve stands at ${fmtUsd(totalReserveUsd)} against ${fmtUsd(vol24hUsd)} 24h volume (${turnover.toFixed(2)}x turnover) [SRC-2].`,
            ...parsedPools.slice(0, 3).map(
              (p) => `${p.dex} (${p.name}): ${fmtPrice(p.priceUsd)} · Liq ${fmtUsd(p.liquidityUsd)} · ${p.buyPressurePct}% buys [SRC-3]`
            ),
          ],
        },
      ],
      trace,
      generatedAt,
    };
  }

  // ── MISSION 1: TOKEN DUE-DILIGENCE MEMO ────────────────────────────
  const riskFlags: string[] = [];
  if (totalReserveUsd < 50_000) riskFlags.push(`Thin onchain liquidity (${fmtUsd(totalReserveUsd)})`);
  if (mintAuthorityActive) riskFlags.push("Mint authority still active");
  if (freezeAuthorityActive) riskFlags.push("Freeze authority still active");
  if (top10Pct !== null && top10Pct > 80) riskFlags.push(`Extreme top-10 holder concentration (${top10Pct.toFixed(1)}%)`);
  if (recentBuyPct < 38) riskFlags.push(`Heavy recent sell pressure (${recentBuyPct}% buy flow)`);

  const verdict: AgentVerdict =
    riskFlags.length === 0 ? "APPROVE" : riskFlags.length === 1 ? "CAUTION" : "BLOCK";

  return {
    runId,
    missionType: "due_diligence",
    prompt: prompt || `Run grounded due-diligence memo on ${token.symbol}`,
    title: `Due-Diligence Memo · ${token.symbol} (${token.name})`,
    verdict,
    verdictReason:
      riskFlags.length === 0
        ? `Clean onchain profile: ${fmtUsd(totalReserveUsd)} liquidity across ${parsedPools.length} venues, mint & freeze authorities revoked, balanced flow (${recentBuyPct}% buys).`
        : `Flagged ${riskFlags.length} risk factor(s): ${riskFlags.join(" · ")}.`,
    token: tokenMeta,
    metrics: [
      { label: "Spot Price", value: fmtPrice(spotPrice), citationId: "SRC-2" },
      {
        label: "Liquidity",
        value: fmtUsd(totalReserveUsd),
        citationId: "SRC-2",
        tone: totalReserveUsd >= 100_000 ? "positive" : "warning",
      },
      { label: "24h Volume", value: fmtUsd(vol24hUsd), citationId: "SRC-2" },
      {
        label: "GT Score",
        value: gtScore !== null ? `${Math.round(gtScore)}/100` : `${recentBuyPct}% Buy`,
        citationId: "SRC-2",
        tone: riskFlags.length === 0 ? "positive" : "warning",
      },
    ],
    sections: [
      {
        heading: "Security & Holder Concentration [SRC-2]",
        bullets: [
          `Mint authority: ${mintAuthorityActive ? `ACTIVE (${String(mintAuthorityRaw).slice(0, 6)}...)` : "Revoked"} · Freeze authority: ${freezeAuthorityActive ? "ACTIVE" : "Revoked"} [SRC-2].`,
          holdersCount !== null
            ? `Tracked holders: ${holdersCount.toLocaleString("en-US")}${top10Pct !== null ? ` · Top 10 concentration: ${top10Pct.toFixed(1)}%` : ""} [SRC-2].`
            : `Market valuation: FDV ${fmtUsd(fdvUsd)} · Market Cap ${fmtUsd(marketCapUsd)} [SRC-2].`,
          gtScore !== null
            ? `CoinGecko GT Security Score: ${Math.round(gtScore)}/100 [SRC-2].`
            : `Active Solana DEX pools verified: ${parsedPools.length} [SRC-3].`,
        ],
      },
      {
        heading: "Liquidity Venues & Recent Order Flow [SRC-3][SRC-4]",
        bullets: [
          ...parsedPools.slice(0, 3).map(
            (p) =>
              `${p.dex} (${p.name}): ${fmtPrice(p.priceUsd)} · Liquidity ${fmtUsd(p.liquidityUsd)} · 24h Vol ${fmtUsd(p.volume24hUsd)} [SRC-3]`
          ),
          `Latest ${rawTrades.length} swaps show ${fmtUsd(recentBuyVol)} buys vs ${fmtUsd(recentSellVol)} sells (${recentBuyPct}% buy flow, max fill ${fmtUsd(largestTradeUsd)}) [SRC-4].`,
        ],
      },
    ],
    trace,
    generatedAt,
  };
}

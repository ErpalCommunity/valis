export type AgentMissionType =
  | "due_diligence"
  | "why_moved"
  | "trade_guard"
  | "pool_scout"
  | "treasury_audit";

export type AgentVerdict = "APPROVE" | "CAUTION" | "BLOCK" | "INFO";

export interface AgentToolStep {
  citationId: string;
  tool: string;
  provider: "CoinGecko API" | "Solana RPC" | "Jupiter Routing";
  endpoint: string;
  durationMs: number;
  status: "ok" | "fallback" | "error";
  summary: string;
  rawSnippet: Record<string, unknown>;
}

export interface GroundedMetric {
  label: string;
  value: string;
  citationId: string;
  tone?: "neutral" | "positive" | "warning" | "danger";
}

export interface MemoSection {
  heading: string;
  bullets: string[];
}

export interface SecurityFlagChip {
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
}

export interface VenueCardData {
  dex: string;
  pair: string;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  buyPressurePct: number;
}

export interface TreasurySlice {
  symbol: string;
  usdValue: number;
  pct: number;
  isStable: boolean;
}

export interface AgentVisuals {
  buyPressurePct?: number;
  securityFlags?: SecurityFlagChip[];
  topVenues?: VenueCardData[];
  ohlcvClosePoints?: number[];
  treasurySlices?: TreasurySlice[];
}

export interface TradeGuardAction {
  approved: boolean;
  side: "buy";
  inputSymbol: "SOL";
  outputSymbol: string;
  outputMint: string;
  outputImageUrl: string | null;
  amountSol: number;
  expectedOutFormatted: string;
  coingeckoSpotUsd: number;
  effectiveSwapPriceUsd: number;
  gapPct: number;
  gapBps: number;
  maxAllowedGapPct: number;
  priceImpactPct: number;
  routeHops: string[];
  rawQuote: Record<string, unknown>;
}

export interface AgentRunResponse {
  runId: string;
  missionType: AgentMissionType;
  prompt: string;
  title: string;
  verdict: AgentVerdict;
  verdictReason: string;
  token?: {
    symbol: string;
    name: string;
    address: string;
    imageUrl: string | null;
    coingeckoUrl: string;
  };
  metrics: GroundedMetric[];
  visuals?: AgentVisuals;
  sections: MemoSection[];
  trace: AgentToolStep[];
  tradeAction?: TradeGuardAction | null;
  generatedAt: string;
}

export interface ScoutRuleSet {
  minLiquidityUsd: number;
  minVolume24hUsd: number;
  minBuyPressurePct: number;
  maxVolatilityDropPct: number;
}

export interface ScoutDecisionItem {
  poolAddress: string;
  tokenAddress: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  dex: string;
  priceUsd: number;
  priceChange24h: number | null;
  liquidityUsd: number;
  volume24hUsd: number;
  buyPressurePct: number;
  decision: "APPROVED" | "REJECTED";
  reasons: string[];
  checkedAt: string;
}

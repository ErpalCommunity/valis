# valis — Autonomous Solana Research, Policy & Execution Agent

**valis** is a grounded, autonomous AI agent and Model Context Protocol (MCP) server for Solana powered by the **CoinGecko API** and live **Solana Mainnet** execution.

Every single figure produced by `valis` is deterministically cited (`[SRC-1]..[SRC-N]`) to a live, inspectable API tool call — zero fabricated numbers, zero black-box hallucinations.

- **Built for:** Superteam × CoinGecko Long Tail Hackathon — *AI Agents with Coingecko Data* track
- **Attribution:** Data provided by [CoinGecko](https://www.coingecko.com/en/api?utm_source=valis&utm_medium=referral)

---

## Core Capabilities

1. **Token Due-Diligence Agent (`due_diligence`)**
   - Resolves any Solana ticker or mint address, inspects CoinGecko security metadata (`mint_authority`, `freeze_authority`, `gt_score`, holder concentration), filters outlier DEX pools, analyzes recent onchain trade flow, and outputs an `APPROVE / CAUTION / BLOCK` memo where every metric links to its raw `[SRC-N]` payload.
2. **"Why Did It Move?" Analyst (`why_moved`)**
   - Combines 24h hourly OHLCV candles, intraday range, volume/liquidity turnover, aggressive buy/sell order flow, and largest whale prints to explain price action with traceable sources.
3. **Agent Trade-Guard Firewall (`trade_guard`)**
   - Compares a live **Jupiter** Solana swap quote against **CoinGecko's** reference spot price and computes the exact oracle gap (`%` and `bps`) and price impact.
   - Autonomously outputs `APPROVE` or `BLOCK` against the policy cap (default `1.0%`), and lets the user sign & execute approved swaps on **Solana Mainnet** directly from the agent response via Phantom, Solflare, or Backpack.
4. **Autonomous New-Pool Scout (`pool_scout` + 30s Daemon)**
   - Continuously screens new and trending Solana DEX pools against configurable policy floors (`Min Liquidity`, `Min 24h Volume`, `Min Buy Flow %`, `Max 24h Drawdown %`), auto-rejecting thin or dumping pools with explicit grounded reasons and one-click Markdown brief export.
5. **DAO / Wallet Treasury Policy Audit (`treasury_audit`)**
   - Reads live SOL and SPL token accounts on Solana Mainnet via RPC, prices all holdings via CoinGecko, audits stablecoin runway (`>= 25%`) and single-asset concentration (`<= 55%`), and drafts a concrete Squads v4 rebalance proposal when policy is breached.
6. **Built-in JSON-RPC 2.0 MCP Server (`/api/mcp`)**
   - Exposes all 5 grounded agent workflows as standard MCP tools (`tools/list`, `tools/call`) so Claude Code, Cursor, or other agents can invoke `valis` directly over HTTP.

---

## Screenshots

### 1. Agent Console — Grounded Token Due Diligence & Live Tool-Call Trace
![valis Agent Console Due Diligence](docs/screenshots/01-agent-console-due-diligence.png)

### 2. Trade-Guard Firewall — Jupiter Quote vs CoinGecko Spot + Solana Execution
![valis Trade-Guard Firewall](docs/screenshots/02-trade-guard-firewall.png)

### 3. Autonomous Pool Scout — Policy-Driven Solana DEX Screening
![valis Autonomous Pool Scout](docs/screenshots/03-autonomous-pool-scout.png)

### 4. Built-in JSON-RPC 2.0 MCP Server Inspector
![valis MCP Server Inspector](docs/screenshots/04-mcp-server-inspector.png)

---

## How Coingecko API is used

CoinGecko API is the grounded data backbone for every autonomous decision in `valis` (`src/lib/coingecko.ts`, `src/lib/agent.ts`):

- **Token Resolution & Search:** `/onchain/search/pools` and `/onchain/networks/solana/tokens/{address}` resolve tickers or mints to canonical Solana tokens with verified token imagery.
- **Token Security & Metadata:** `/onchain/networks/solana/tokens/{address}/info` provides `mint_authority`, `freeze_authority`, `gt_score`, holder counts, and top-10 holder concentration.
- **Venue Liquidity & Order Flow:** `/onchain/networks/solana/tokens/{address}/pools` and `/onchain/networks/solana/pools/{pool}/trades` power venue depth ranking, outlier-pool filtering, buy/sell volume ratios, and whale print detection.
- **Historical OHLCV Attribution:** `/onchain/networks/solana/pools/{pool}/ohlcv/hour` supplies 24-hour candle structure for the *"Why Did It Move?"* analyst.
- **Autonomous Pool Discovery:** `/onchain/networks/solana/new_pools` and `/onchain/networks/solana/trending_pools` feed the live Pool Scout policy engine.
- **Reference Spot Pricing:** `/simple/price` (SOL/USD) and `/onchain/simple/networks/solana/token_price/{addresses}` provide the oracle reference price for the **Trade-Guard Firewall** and **Treasury Policy Audit**.

`valis` supports `COINGECKO_API_KEY` (Analyst/Pro), `COINGECKO_DEMO_API_KEY` (Demo), and automatic fallback to public GeckoTerminal endpoints with TTL caching. All CoinGecko data is attributed in the UI header, footer, and exported briefs.

---

## How Solana is used

- **Direct Mainnet Wallet Connection:** Native Solana wallet connector (`src/components/SolanaWalletProvider.tsx`) supporting Phantom, Solflare, and Backpack with `VersionedTransaction` signing.
- **Guarded Onchain Swap Execution:** When the **Trade-Guard Firewall** approves a Jupiter quote against CoinGecko spot, `/api/trade/swap` builds a live Solana Mainnet Jupiter swap transaction that the user signs and broadcasts directly from the agent memo, returning a Solscan transaction link.
- **Live Onchain Treasury Reads:** `/api/agent/run` (`treasury_audit`) queries Solana Mainnet via server-side `SOLANA_RPC_URL` (`getBalance` and `getParsedTokenAccountsByOwner` on the SPL Token Program `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) to audit real wallet/multisig holdings.
- **Solana Onchain Market Intelligence:** All 5 agent missions and all 5 MCP tools operate natively on Solana (`network=solana`) mints, pools, and DEX venues (Raydium, Orca Whirlpool, Meteora, PumpSwap).

---

## Connect `valis` as an MCP Server

Add `valis` to Claude Code, Cursor, or any MCP client:

```json
{
  "mcpServers": {
    "valis": {
      "transport": "http",
      "url": "https://valis-agent.vercel.app/api/mcp"
    }
  }
}
```

Or test directly with `curl`:

```bash
curl -X POST http://localhost:3000/api/mcp \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"price_check_guard","arguments":{"token":"WIF","amountSol":1,"maxGapPct":1.0}}}'
```

---

## Local Setup

1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/ErpalCommunity/valis.git
   cd valis
   npm install --legacy-peer-deps
   ```
2. Copy `.env.example` to `.env.local` and add your keys (no keys are committed to git):
   ```bash
   cp .env.example .env.local
   ```
   ```env
   # CoinGecko API Key (Analyst / Pro recommended, or Demo key)
   COINGECKO_API_KEY=
   COINGECKO_DEMO_API_KEY=

   # Server-side Solana Mainnet RPC (Helius recommended)
   SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
   ```
3. Run the development or production server:
   ```bash
   npm run dev
   # or
   npm run build && npm run start
   ```
4. Open [http://localhost:3000](http://localhost:3000).

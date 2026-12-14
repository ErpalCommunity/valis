# valis — Grounded Autonomous Solana Agent & MCP Server

[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Solana Mainnet](https://img.shields.io/badge/Solana-Mainnet-14F195?style=flat-square&logo=solana&logoColor=black)](https://solana.com)
[![MCP JSON-RPC 2.0](https://img.shields.io/badge/MCP-JSON--RPC%202.0-FF4D00?style=flat-square)](https://valis-agent.vercel.app/api/mcp)
[![CoinGecko API](https://img.shields.io/badge/Data-CoinGecko%20API-8DC63F?style=flat-square)](https://www.coingecko.com/en/api)
[![MIT License](https://img.shields.io/badge/License-MIT-222222?style=flat-square)](LICENSE)

**valis** is a grounded, autonomous Solana research, policy, and execution agent with a built-in **Model Context Protocol (MCP)** server powered by the **CoinGecko API**.

Every single figure produced by `valis` is deterministically cited (`[SRC-1]..[SRC-N]`) to a live, inspectable API tool call — zero fabricated numbers, zero black-box hallucinations.

- **Live App:** [https://valis-agent.vercel.app](https://valis-agent.vercel.app)
- **Live MCP Endpoint (JSON-RPC 2.0):** `https://valis-agent.vercel.app/api/mcp`
- **Demo Video:** [https://youtu.be/VRylPmpBmjo](https://youtu.be/VRylPmpBmjo)
- **Track:** Superteam × CoinGecko Long Tail Hackathon — *AI Agents with CoinGecko Data*
- **Attribution:** Data provided by [CoinGecko](https://www.coingecko.com/en/api?utm_source=valis&utm_medium=referral)

---

## Architecture

```mermaid
flowchart LR
  Client[Web Console / Claude Code / Cursor] --> Run[/api/agent/run]
  Client --> Scout[/api/agent/scout]
  Client --> MCP[/api/mcp JSON-RPC 2.0]
  Run & Scout & MCP --> Orch[Deterministic Agent Orchestrator]
  Orch --> CG[CoinGecko Onchain & Spot API]
  Orch --> RPC[Solana Mainnet RPC / Helius]
  Orch --> JUP[Jupiter Swap Quote v1]
  Client --> Swap[/api/trade/swap + Privy Solana] --> Mainnet[Solana Mainnet]
```

## API Endpoints

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/agent/run` | `POST` | Executes any of the 5 autonomous missions (`due_diligence`, `why_moved`, `trade_guard`, `pool_scout`, `treasury_audit`) with `[SRC-N]` citations |
| `/api/agent/scout` | `GET / POST` | Screens live new & trending Solana pools against configurable liquidity, volume, buy-flow, and drawdown rules |
| `/api/mcp` | `GET / POST` | Standard JSON-RPC 2.0 MCP server (`initialize`, `tools/list`, `tools/call`) exposing all 5 grounded tools |
| `/api/trade/swap` | `POST` | Builds a Solana Mainnet `VersionedTransaction` from a Trade-Guard approved Jupiter quote |

---

## Core Capabilities

1. **Token Due-Diligence Agent (`due_diligence`)** — Resolves any Solana ticker or mint, inspects CoinGecko security metadata (`mint_authority`, `freeze_authority`, `gt_score`, holder concentration), filters outlier DEX pools, visualizes buy/sell order flow and top Solana DEX venues, and outputs an `APPROVE / CAUTION / BLOCK` memo with raw `[SRC-N]` citations.
2. **"Why Did It Move?" Analyst (`why_moved`)** — Combines 24h hourly OHLCV candles (rendered as a live SVG price curve), intraday range, volume/liquidity turnover, aggressive buy/sell order flow, and largest whale prints.
3. **Agent Trade-Guard Firewall (`trade_guard`)** — Compares a live **Jupiter** swap quote against **CoinGecko's** reference spot price, computes exact oracle gap (`%` and `bps`), outputs `APPROVE` or `BLOCK` against policy, and executes approved swaps on **Solana Mainnet** via Privy (Phantom / Solflare / Backpack).
4. **Autonomous New-Pool Scout (`pool_scout` + 30s Daemon)** — Continuously screens new and trending Solana DEX pools against configurable policy floors (`Min Liquidity`, `Min 24h Volume`, `Min Buy Flow %`, `Max 24h Drawdown %`), auto-rejecting unsafe pools with grounded reasons and Markdown brief export.
5. **DAO / Wallet Treasury Policy Audit (`treasury_audit`)** — Reads live SOL and SPL token accounts on Solana Mainnet via Helius RPC, prices all holdings via CoinGecko, renders an allocation mix bar, audits stablecoin runway (`>= 25%`) and single-asset concentration (`<= 55%`), and drafts Squads v4 rebalance proposals.
6. **Built-in JSON-RPC 2.0 MCP Server (`/api/mcp`)** — Exposes all 5 grounded agent workflows as standard MCP tools with an interactive in-app MCP Inspector.

---

## Screenshots

### 1. Agent Console — Grounded Token Due Diligence & Live Tool-Call Trace
![valis Agent Console Due Diligence](docs/screenshots/01-agent-console-due-diligence.png)

### 2. 24h Move Attribution & Live OHLCV Price Curve (`BONK`)
![valis 24h Move Attribution](docs/screenshots/02-trade-guard-firewall.png)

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

- **Privy Solana-Only Wallet Connection:** Users connect Phantom, Solflare, or Backpack on `solana:mainnet` via `@privy-io/react-auth/solana` (`src/components/SolanaWalletProvider.tsx`).
- **Guarded Onchain Swap Execution:** When the **Trade-Guard Firewall** approves a Jupiter quote against CoinGecko spot, `/api/trade/swap` builds a live Solana Mainnet Jupiter `VersionedTransaction` that the user signs and broadcasts directly from the agent report, returning a Solscan transaction link.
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
curl -X POST https://valis-agent.vercel.app/api/mcp \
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
2. Copy `.env.example` to `.env.local` and configure your environment variables (no real keys are committed):
   ```bash
   cp .env.example .env.local
   ```
   ```env
   COINGECKO_API_KEY=
   COINGECKO_DEMO_API_KEY=
   SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
   NEXT_PUBLIC_PRIVY_APP_ID=
   PRIVY_APP_SECRET=
   ```
3. Run the development or production server:
   ```bash
   npm run dev
   # or
   npm run build && npm run start
   ```
4. Open [http://localhost:3000](http://localhost:3000).

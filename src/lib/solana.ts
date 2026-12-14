import { Connection, PublicKey } from "@solana/web3.js";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

export function isValidSolanaAddress(value: string): boolean {
  try {
    new PublicKey(value.trim());
    return true;
  } catch {
    return false;
  }
}

export function getSolanaConnection(): Connection {
  const rpc =
    process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  return new Connection(rpc, "confirmed");
}

export interface WalletHoldingRaw {
  mint: string;
  uiAmount: number;
  decimals: number;
}

export async function fetchWalletHoldings(address: string): Promise<{
  sol: number;
  tokens: WalletHoldingRaw[];
  durationMs: number;
}> {
  const t0 = Date.now();
  const conn = getSolanaConnection();
  const owner = new PublicKey(address);

  const [lamportsSettled, tokensSettled] = await Promise.allSettled([
    conn.getBalance(owner, "confirmed"),
    conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
  ]);

  const sol =
    lamportsSettled.status === "fulfilled" ? lamportsSettled.value / 1_000_000_000 : 0;

  const tokens: WalletHoldingRaw[] = [];
  if (tokensSettled.status === "fulfilled") {
    for (const acc of tokensSettled.value.value) {
      const info = acc.account.data.parsed?.info as
        | { mint?: string; tokenAmount?: { uiAmount?: number; decimals?: number } }
        | undefined;
      const amt = Number(info?.tokenAmount?.uiAmount ?? 0);
      if (info?.mint && amt > 0) {
        tokens.push({
          mint: info.mint,
          uiAmount: amt,
          decimals: Number(info.tokenAmount?.decimals ?? 6),
        });
      }
    }
  }

  return { sol, tokens, durationMs: Date.now() - t0 };
}

export interface JupiterQuoteRaw {
  outAmount?: string;
  priceImpactPct?: string;
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
}

export async function fetchJupiterQuote(
  inputMint: string,
  outputMint: string,
  amountAtomic: string,
  slippageBps = 50
): Promise<{ quote: JupiterQuoteRaw | null; durationMs: number; endpoint: string }> {
  const t0 = Date.now();
  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount: amountAtomic,
    slippageBps: String(slippageBps),
  });
  const urls = [
    `https://lite-api.jup.ag/swap/v1/quote?${params.toString()}`,
    `https://quote-api.jup.ag/v6/quote?${params.toString()}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const data = (await res.json()) as JupiterQuoteRaw;
      if (data?.outAmount && Number(data.outAmount) > 0) {
        return { quote: data, durationMs: Date.now() - t0, endpoint: url.split("?")[0] };
      }
    } catch {
      continue;
    }
  }
  return { quote: null, durationMs: Date.now() - t0, endpoint: "https://lite-api.jup.ag/swap/v1/quote" };
}

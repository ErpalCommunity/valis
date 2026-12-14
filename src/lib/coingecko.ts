export interface ResolvedToken {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
}

export const KNOWN_TOKENS: Record<string, ResolvedToken> = {
  JUP: {
    address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    symbol: "JUP",
    name: "Jupiter",
    imageUrl: "https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489",
  },
  BONK: {
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    symbol: "BONK",
    name: "Bonk",
    imageUrl: "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
  },
  WIF: {
    address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    symbol: "WIF",
    name: "dogwifhat",
    imageUrl: "https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428",
  },
  PYTH: {
    address: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
    symbol: "PYTH",
    name: "Pyth Network",
    imageUrl: "https://coin-images.coingecko.com/coins/images/31924/large/pyth.png?1701245725",
  },
  RAY: {
    address: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
    symbol: "RAY",
    name: "Raydium",
    imageUrl: "https://coin-images.coingecko.com/coins/images/13928/large/PSigc4ie_400x400.jpg?1696513668",
  },
  ORCA: {
    address: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE",
    symbol: "ORCA",
    name: "Orca",
    imageUrl: "https://coin-images.coingecko.com/coins/images/17547/large/Orca_Logo.png?1696517083",
  },
  JTO: {
    address: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
    symbol: "JTO",
    name: "Jito",
    imageUrl: "https://coin-images.coingecko.com/coins/images/33228/large/jto.png?1701137022",
  },
  KMNO: {
    address: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS",
    symbol: "KMNO",
    name: "Kamino",
    imageUrl: "https://coin-images.coingecko.com/coins/images/35801/large/Kamino_200x200.png?1767944671",
  },
  POPCAT: {
    address: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
    symbol: "POPCAT",
    name: "Popcat",
    imageUrl: "https://coin-images.coingecko.com/coins/images/33760/large/image.jpg?1702964227",
  },
  SOL: {
    address: "So11111111111111111111111111111111111111112",
    symbol: "SOL",
    name: "Solana",
    imageUrl: "https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg?1696520989",
  },
  USDC: {
    address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    symbol: "USDC",
    name: "USD Coin",
    imageUrl: "https://coin-images.coingecko.com/coins/images/6319/large/usdc.png?1696506694",
  },
};

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit || Date.now() > hit.expiresAt) return null;
  return hit.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function getCgConfig() {
  const proKey = process.env.COINGECKO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();
  if (proKey) {
    return {
      base: "https://pro-api.coingecko.com/api/v3/onchain",
      headers: { accept: "application/json", "x-cg-pro-api-key": proKey } as Record<string, string>,
      tier: "analyst_pro" as const,
    };
  }
  if (demoKey) {
    return {
      base: "https://api.coingecko.com/api/v3/onchain",
      headers: { accept: "application/json", "x-cg-demo-api-key": demoKey } as Record<string, string>,
      tier: "demo" as const,
    };
  }
  return {
    base: "https://api.geckoterminal.com/api/v2",
    headers: { accept: "application/json;version=20230302" } as Record<string, string>,
    tier: "public_geckoterminal" as const,
  };
}

export async function fetchCgOnchain<T>(
  path: string,
  ttlMs = 25_000
): Promise<{ data: T | null; durationMs: number; status: "ok" | "fallback" | "error" }> {
  const t0 = Date.now();
  const cfg = getCgConfig();
  const key = `${cfg.tier}:${path}`;
  const cached = getCached<T>(key);
  if (cached) {
    return { data: cached, durationMs: Math.max(1, Date.now() - t0), status: "ok" };
  }

  try {
    const res = await fetch(`${cfg.base}${path}`, {
      headers: cfg.headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const json = (await res.json()) as T;
      setCached(key, json, ttlMs);
      return { data: json, durationMs: Date.now() - t0, status: "ok" };
    }
    if (cfg.tier !== "public_geckoterminal" && (res.status === 401 || res.status === 429)) {
      const fb = await fetch(`https://api.geckoterminal.com/api/v2${path}`, {
        headers: { accept: "application/json;version=20230302" },
        signal: AbortSignal.timeout(10_000),
      });
      if (fb.ok) {
        const json = (await fb.json()) as T;
        setCached(`public:${path}`, json, ttlMs);
        return { data: json, durationMs: Date.now() - t0, status: "fallback" };
      }
    }
  } catch {
    // graceful degrade
  }
  return { data: null, durationMs: Date.now() - t0, status: "error" };
}

export async function fetchSolSpotPrice(): Promise<{ price: number; durationMs: number }> {
  const t0 = Date.now();
  const cached = getCached<number>("cg:sol_spot");
  if (cached) return { price: cached, durationMs: Math.max(1, Date.now() - t0) };

  const proKey = process.env.COINGECKO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();
  const url = proKey
    ? "https://pro-api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd"
    : "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd";
  const headers: Record<string, string> = { accept: "application/json" };
  if (proKey) headers["x-cg-pro-api-key"] = proKey;
  else if (demoKey) headers["x-cg-demo-api-key"] = demoKey;

  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = (await res.json()) as { solana?: { usd?: number } };
      const p = Number(json.solana?.usd ?? 0);
      if (p > 0) {
        setCached("cg:sol_spot", p, 60_000);
        return { price: p, durationMs: Date.now() - t0 };
      }
    }
  } catch {
    // ignore
  }
  return { price: 100, durationMs: Date.now() - t0 };
}

export async function fetchSimpleTokenPrices(
  addresses: string[]
): Promise<{ prices: Record<string, number>; durationMs: number }> {
  const t0 = Date.now();
  const unique = Array.from(new Set(addresses.filter(Boolean))).slice(0, 25);
  if (unique.length === 0) return { prices: {}, durationMs: 1 };

  const res = await fetchCgOnchain<Record<string, unknown>>(
    `/simple/networks/solana/token_price/${encodeURIComponent(unique.join(","))}`,
    30_000
  );
  const raw = (
    (res.data?.data as Record<string, unknown> | undefined)?.attributes as
      | Record<string, unknown>
      | undefined
  )?.token_prices as Record<string, string> | undefined;

  const prices: Record<string, number> = {};
  if (raw) {
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) prices[k] = n;
    }
  }
  return { prices, durationMs: Date.now() - t0 };
}

export async function resolveTokenQuery(
  query: string
): Promise<{ token: ResolvedToken | null; durationMs: number; endpoint: string }> {
  const t0 = Date.now();
  const clean = query.trim();
  const upper = clean.toUpperCase();
  if (KNOWN_TOKENS[upper]) {
    return {
      token: KNOWN_TOKENS[upper],
      durationMs: 1,
      endpoint: `/onchain/networks/solana/tokens/${KNOWN_TOKENS[upper].address}`,
    };
  }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)) {
    const res = await fetchCgOnchain<Record<string, unknown>>(
      `/networks/solana/tokens/${encodeURIComponent(clean)}`
    );
    const attrs = (res.data?.data as Record<string, unknown> | undefined)?.attributes as
      | Record<string, unknown>
      | undefined;
    if (attrs) {
      return {
        token: {
          address: clean,
          symbol: String(attrs.symbol || "TOKEN").toUpperCase(),
          name: String(attrs.name || "Solana Token"),
          imageUrl: (attrs.image_url as string) || null,
        },
        durationMs: Date.now() - t0,
        endpoint: `/onchain/networks/solana/tokens/${clean}`,
      };
    }
  }

  const endpoint = `/onchain/search/pools?query=${encodeURIComponent(clean)}&network=solana`;
  const res = await fetchCgOnchain<Record<string, unknown>>(
    `/search/pools?query=${encodeURIComponent(clean)}&network=solana&include=base_token`
  );
  const pools = (res.data?.data ?? []) as Array<Record<string, unknown>>;
  const included = (res.data?.included ?? []) as Array<Record<string, unknown>>;
  const map = new Map<string, Record<string, unknown>>();
  for (const inc of included) {
    if (inc.type === "token" && typeof inc.id === "string") {
      map.set(inc.id, (inc.attributes ?? {}) as Record<string, unknown>);
    }
  }

  let best: { token: ResolvedToken; score: number } | null = null;
  for (const p of pools) {
    const a = (p.attributes ?? {}) as Record<string, unknown>;
    const rels = (p.relationships ?? {}) as Record<string, Record<string, Record<string, string>>>;
    const baseId = rels?.base_token?.data?.id;
    if (!baseId) continue;
    const addr = baseId.replace(/^solana_/, "");
    const tok = map.get(baseId);
    const vol = Number((a.volume_usd as Record<string, string> | undefined)?.h24 ?? 0);
    const liq = Number(a.reserve_in_usd ?? 0);
    const score = vol * 2 + liq;
    if (!best || score > best.score) {
      best = {
        score,
        token: {
          address: addr,
          symbol: String(tok?.symbol || String(a.name || "").split("/")[0].trim() || "TOKEN").toUpperCase(),
          name: String(tok?.name || String(a.name || "Solana Token").split("/")[0].trim()),
          imageUrl: (tok?.image_url as string) || null,
        },
      };
    }
  }

  return { token: best?.token ?? null, durationMs: Date.now() - t0, endpoint };
}

export function formatDexLabel(id: string): string {
  const map: Record<string, string> = {
    raydium: "Raydium",
    "raydium-clmm": "Raydium CLMM",
    orca: "Orca",
    "orca-whirlpool": "Orca Whirlpool",
    meteora: "Meteora",
    "meteora-dlmm": "Meteora DLMM",
    pumpswap: "PumpSwap",
    pumpfun: "Pump.fun",
  };
  return map[id.toLowerCase()] || id;
}

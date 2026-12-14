import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      quoteResponse?: Record<string, unknown>;
      userPublicKey?: string;
    };

    if (!body.quoteResponse || !body.userPublicKey) {
      return NextResponse.json(
        { error: "Missing quoteResponse or userPublicKey" },
        { status: 400 }
      );
    }

    const payload = {
      quoteResponse: body.quoteResponse,
      userPublicKey: body.userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: "auto",
    };

    const endpoints = [
      "https://lite-api.jup.ag/swap/v1/swap",
      "https://quote-api.jup.ag/v6/swap",
    ];

    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { swapTransaction?: string };
        if (data?.swapTransaction) {
          return NextResponse.json({ swapTransaction: data.swapTransaction });
        }
      } catch {
        continue;
      }
    }

    return NextResponse.json(
      { error: "Failed to build Solana swap transaction from Jupiter" },
      { status: 502 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Swap build failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

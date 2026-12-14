import { NextRequest, NextResponse } from "next/server";
import { runAutonomousPoolScout } from "@/lib/agent";
import type { ScoutRuleSet } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const rules: Partial<ScoutRuleSet> = {};
    if (sp.get("minLiquidityUsd")) rules.minLiquidityUsd = Number(sp.get("minLiquidityUsd"));
    if (sp.get("minVolume24hUsd")) rules.minVolume24hUsd = Number(sp.get("minVolume24hUsd"));
    if (sp.get("minBuyPressurePct")) rules.minBuyPressurePct = Number(sp.get("minBuyPressurePct"));
    if (sp.get("maxVolatilityDropPct")) rules.maxVolatilityDropPct = Number(sp.get("maxVolatilityDropPct"));

    const data = await runAutonomousPoolScout(rules);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { rules?: Partial<ScoutRuleSet> };
    const data = await runAutonomousPoolScout(body?.rules);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

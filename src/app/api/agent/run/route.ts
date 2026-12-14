import { NextRequest, NextResponse } from "next/server";
import { runValisAgent, type AgentRunInput } from "@/lib/agent";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AgentRunInput;
    const result = await runValisAgent(body || {});
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

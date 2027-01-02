import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { createRateLimiter } from "@/lib/rate-limit";
import { resultsReady } from "@/modules/code-bot";

const perTask = createRateLimiter({ limit: 10, windowMs: 60_000 });
const schema = z.object({ issue: z.number().int().positive() });

/** A step of the code bot ended in GitHub. This is only a nudge: the result itself is read from GitHub. */
export async function POST(req: Request) {
  await connection();
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!perTask(String(body.data.issue)).ok) return NextResponse.json({ error: "too many" }, { status: 429 });
  try {
    await resultsReady(body.data.issue);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("code bot could not read a result", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "not read" }, { status: 502 });
  }
}

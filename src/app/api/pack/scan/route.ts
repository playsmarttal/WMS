import { connection } from "next/server";
import { NextResponse } from "next/server";
import { recordScanEvent } from "@/domain/metrics";
import { scanPackLine } from "@/domain/pack";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";
import { parseBody, packScanSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pack]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(packScanSchema, await req.json());
    const started = Date.now();
    const task = await scanPackLine({ ...body, userId: auth.user.id });
    await recordScanEvent({
      kind: "pack",
      clientScanId: body.clientScanId,
      durationMs: Date.now() - started,
      userId: auth.user.id,
      entityId: body.packTaskLineId,
    });
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

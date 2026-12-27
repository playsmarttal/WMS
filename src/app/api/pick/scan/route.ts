import { connection } from "next/server";
import { NextResponse } from "next/server";
import { recordScanEvent } from "@/domain/metrics";
import { scanPickLine } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";
import { parseBody, pickScanSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(pickScanSchema, await req.json());
    const started = Date.now();
    const task = await scanPickLine({ ...body, userId: auth.user.id });
    await recordScanEvent({
      kind: "pick",
      clientScanId: body.clientScanId,
      durationMs: Date.now() - started,
      userId: auth.user.id,
      entityId: body.pickTaskLineId ?? body.pickTaskId,
    });
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

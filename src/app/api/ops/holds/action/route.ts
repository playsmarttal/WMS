import { connection } from "next/server";
import { NextResponse } from "next/server";
import { cancelHold, explainHold, releaseHold } from "@/domain/holds";
import { withUser } from "@/lib/api-auth";
import { holdActionSchema, parseBody } from "@/lib/validators";

const actions = {
  explain: explainHold,
  release: releaseHold,
  cancel: cancelHold,
} as const;

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(holdActionSchema, await req.json());
    const board = await actions[body.action](
      body.orderId,
      body.explanation,
      auth.user.id,
    );
    return NextResponse.json({ ...board, canAct: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("לא נמצאה") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

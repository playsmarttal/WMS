import { connection } from "next/server";
import { NextResponse } from "next/server";
import { cancelPick } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";
import { parseBody, pickCancelSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(pickCancelSchema, await req.json());
    const task = await cancelPick(body.pickTaskId, body.reason, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

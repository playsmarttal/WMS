import { connection } from "next/server";
import { NextResponse } from "next/server";
import { completePick } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";
import { parseBody, pickTaskIdSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(pickTaskIdSchema, await req.json());
    const task = await completePick(body.pickTaskId, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

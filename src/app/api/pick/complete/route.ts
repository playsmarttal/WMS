import { connection } from "next/server";
import { NextResponse } from "next/server";
import { completePick } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as { pickTaskId?: string };
    if (!body.pickTaskId) {
      return NextResponse.json({ error: "pickTaskId is required" }, { status: 400 });
    }
    const task = await completePick(body.pickTaskId, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

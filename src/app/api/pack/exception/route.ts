import { connection } from "next/server";
import { NextResponse } from "next/server";
import { markPackException } from "@/domain/pack";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["packer", "ops", "picker"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as { packTaskId?: string; reason?: string };
    if (!body.packTaskId || !body.reason) {
      return NextResponse.json(
        { error: "packTaskId and reason are required" },
        { status: 400 },
      );
    }
    const task = await markPackException(
      body.packTaskId,
      body.reason,
      auth.user.id,
    );
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

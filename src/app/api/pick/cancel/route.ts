import { connection } from "next/server";
import { NextResponse } from "next/server";
import { cancelPick } from "@/domain/pick";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as { pickTaskId?: string; reason?: string };
    if (!body.pickTaskId) {
      return NextResponse.json({ error: "pickTaskId is required" }, { status: 400 });
    }
    const task = await cancelPick(body.pickTaskId, body.reason);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

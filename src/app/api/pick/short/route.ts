import { connection } from "next/server";
import { NextResponse } from "next/server";
import { markShort } from "@/domain/pick";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as { pickTaskLineId?: string };
    if (!body.pickTaskLineId) {
      return NextResponse.json({ error: "pickTaskLineId is required" }, { status: 400 });
    }
    const task = await markShort(body.pickTaskLineId);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

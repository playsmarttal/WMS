import { connection } from "next/server";
import { NextResponse } from "next/server";
import { completePack } from "@/domain/pack";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as { packTaskId?: string };
    if (!body.packTaskId) {
      return NextResponse.json({ error: "packTaskId is required" }, { status: 400 });
    }
    const task = await completePack(body.packTaskId);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

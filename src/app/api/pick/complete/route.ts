import { connection } from "next/server";
import { NextResponse } from "next/server";
import { completePick } from "@/domain/pick";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as { pickTaskId?: string };
    if (!body.pickTaskId) {
      return NextResponse.json({ error: "pickTaskId is required" }, { status: 400 });
    }
    const task = await completePick(body.pickTaskId);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

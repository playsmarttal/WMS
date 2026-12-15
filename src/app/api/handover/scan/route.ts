import { connection } from "next/server";
import { NextResponse } from "next/server";
import { handoverByTracking } from "@/domain/handover";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as { tracking?: string };
    if (!body.tracking) {
      return NextResponse.json({ error: "tracking is required" }, { status: 400 });
    }
    const parcel = await handoverByTracking(body.tracking);
    return NextResponse.json({ parcel });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

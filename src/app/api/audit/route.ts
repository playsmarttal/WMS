import { connection } from "next/server";
import { NextResponse } from "next/server";
import { listRecentAudit } from "@/domain/audit";

export async function GET() {
  await connection();
  try {
    const events = await listRecentAudit(80);
    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { connection } from "next/server";
import { NextResponse } from "next/server";
import { listAwaitingHandover } from "@/domain/handover";

export async function GET() {
  await connection();
  try {
    const parcels = await listAwaitingHandover();
    return NextResponse.json({ parcels });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

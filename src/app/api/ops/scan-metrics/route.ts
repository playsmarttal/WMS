import { connection } from "next/server";
import { NextResponse } from "next/server";
import { scanTimingSummary } from "@/domain/metrics";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.ops]);
  if (auth instanceof NextResponse) return auth;
  try {
    const summary = await scanTimingSummary();
    return NextResponse.json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

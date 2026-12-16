import { connection } from "next/server";
import { NextResponse } from "next/server";
import { scanTimingSummary } from "@/domain/metrics";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["ops", "picker", "packer", "sales", "marketing"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const summary = await scanTimingSummary();
    return NextResponse.json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

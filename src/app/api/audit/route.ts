import { connection } from "next/server";
import { NextResponse } from "next/server";
import { listRecentAudit } from "@/domain/audit";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["ops", "picker", "packer"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const events = await listRecentAudit(80);
    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

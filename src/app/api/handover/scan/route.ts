import { connection } from "next/server";
import { NextResponse } from "next/server";
import { handoverByTracking } from "@/domain/handover";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";
import { handoverScanSchema, parseBody } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.handover]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(handoverScanSchema, await req.json());
    const parcel = await handoverByTracking(body.tracking, auth.user.id);
    return NextResponse.json({ parcel });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

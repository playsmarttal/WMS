import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { listAwaitingHandover } from "@/domain/handover";
import { maskContacts } from "@/domain/role-data";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.handover]);
  if (auth instanceof NextResponse) return auth;
  try {
    const parcels = await listAwaitingHandover();
    return NextResponse.json({ parcels: parcels.map(maskContacts) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

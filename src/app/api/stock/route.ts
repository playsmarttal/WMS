import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { listStockOnHand } from "@/domain/stock";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.stock]);
  if (auth instanceof NextResponse) return auth;
  try {
    const stock = await listStockOnHand();
    return NextResponse.json({ stock });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

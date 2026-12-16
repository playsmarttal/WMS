import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.ops]);
  if (auth instanceof NextResponse) return auth;
  try {
    const db = getDb();
    const rows = await db
      .select({
        status: orders.status,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .groupBy(orders.status);

    const counts = Object.fromEntries(rows.map((r) => [r.status, r.count]));
    return NextResponse.json({ counts });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

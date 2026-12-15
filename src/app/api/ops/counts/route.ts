import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { orders } from "@/db/schema";

export async function GET() {
  await connection();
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

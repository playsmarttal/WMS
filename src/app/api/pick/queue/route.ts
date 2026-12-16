import { asc, eq, sql } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pick]);
  if (auth instanceof NextResponse) return auth;
  try {
    const db = getDb();
    const rows = await db
      .select({
        id: orders.id,
        externalId: orders.externalId,
        type: orders.type,
        status: orders.status,
        recipientName: orders.recipientName,
        shipCity: orders.shipCity,
        notes: orders.notes,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.status, "waiting_for_picking"))
      .orderBy(
        sql`case when ${orders.type} = 'same_day' then 0 else 1 end`,
        asc(orders.createdAt),
      );

    return NextResponse.json({ orders: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

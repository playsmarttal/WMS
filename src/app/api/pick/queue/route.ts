import { asc, eq, inArray, sql } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { orderLines, orders } from "@/db/schema";
import { SCREEN_ROLES } from "@/domain/access";
import { listOpenPicks } from "@/domain/open-picks";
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

    const ids = rows.map((row) => row.id);
    const lines = ids.length
      ? await db
          .select({
            orderId: orderLines.orderId,
            quantity: orderLines.quantity,
            productId: orderLines.productId,
          })
          .from(orderLines)
          .where(inArray(orderLines.orderId, ids))
      : [];
    const units = new Map<string, number>();
    const skus = new Map<string, Set<string>>();
    for (const line of lines) {
      units.set(line.orderId, (units.get(line.orderId) ?? 0) + line.quantity);
      const set = skus.get(line.orderId) ?? new Set<string>();
      set.add(line.productId);
      skus.set(line.orderId, set);
    }

    const seesAll = auth.user.roles.some((role) => ["admin", "ops", "operations"].includes(role));
    const openPicks = await listOpenPicks(seesAll ? undefined : auth.user.id);

    return NextResponse.json({
      openPicks: openPicks
        .map(({ pickerId, ...pick }) => ({ ...pick, mine: pickerId === auth.user.id }))
        .sort((a, b) => Number(b.mine) - Number(a.mine)),
      orders: rows.map((row) => ({
        ...row,
        unitCount: units.get(row.id) ?? 0,
        skuCount: skus.get(row.id)?.size ?? 0,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

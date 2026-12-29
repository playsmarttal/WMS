import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { baskets, orders, pickTaskLines, pickTasks, users } from "@/db/schema";

/** Picks already started, so a worker can return to a half-filled basket. */
export async function listOpenPicks(pickerId?: string) {
  const db = getDb();
  return db
    .select({
      taskId: pickTasks.id,
      externalId: orders.externalId,
      type: orders.type,
      basketBarcode: baskets.barcode,
      pickerId: pickTasks.pickerId,
      pickerName: users.name,
      pickedUnits: sql<number>`coalesce(sum(${pickTaskLines.pickedQty}), 0)::int`,
      expectedUnits: sql<number>`coalesce(sum(${pickTaskLines.expectedQty}), 0)::int`,
    })
    .from(pickTasks)
    .innerJoin(orders, eq(pickTasks.orderId, orders.id))
    .innerJoin(pickTaskLines, eq(pickTaskLines.pickTaskId, pickTasks.id))
    .leftJoin(baskets, eq(pickTasks.basketId, baskets.id))
    .leftJoin(users, eq(pickTasks.pickerId, users.id))
    .where(
      and(
        eq(pickTasks.status, "in_progress"),
        eq(orders.status, "in_picking"),
        pickerId ? eq(pickTasks.pickerId, pickerId) : undefined,
      ),
    )
    .groupBy(pickTasks.id, orders.id, baskets.id, users.id)
    .orderBy(pickTasks.startedAt);
}

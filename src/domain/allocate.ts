import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  orderLines,
  orderStatusHistory,
  orders,
  products,
  stockAllocations,
} from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { availableQty, locationsWithStock } from "@/domain/stock";

/**
 * ORD-11 / R11: move new → waiting_for_picking only when every line
 * has a StockAllocation. Otherwise stay new or go on_hold.
 */
export async function allocateOrder(orderId: string, userId?: string) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) throw new Error("Order not found");
  if (order.status !== "new" && order.status !== "on_hold") {
    throw new Error(`Cannot allocate order in status ${order.status}`);
  }

  const lines = await db
    .select({
      line: orderLines,
      product: products,
    })
    .from(orderLines)
    .innerJoin(products, eq(orderLines.productId, products.id))
    .where(eq(orderLines.orderId, orderId));

  if (lines.length === 0) throw new Error("Order has no lines");

  // Drop prior reservations if re-allocating from hold
  const existing = await db
    .select({ id: stockAllocations.id })
    .from(stockAllocations)
    .innerJoin(orderLines, eq(stockAllocations.orderLineId, orderLines.id))
    .where(
      and(
        eq(orderLines.orderId, orderId),
        inArray(stockAllocations.status, ["reserved", "released"]),
      ),
    );
  if (existing.length > 0) {
    await db
      .delete(stockAllocations)
      .where(
        inArray(
          stockAllocations.id,
          existing.map((e) => e.id),
        ),
      );
  }

  const shortages: string[] = [];

  for (const row of lines) {
    const need = row.line.quantity;
    const avail = await availableQty(row.product.id);
    if (avail < need) {
      shortages.push(
        `${row.product.sku}: need ${need}, available ${avail}` +
          (row.line.type === "gift" ? " (gift)" : ""),
      );
      continue;
    }

    // Gift stock check at ingestion/allocate (PRM-17)
    if (row.line.type === "gift" && avail < need) {
      shortages.push(`Gift ${row.product.sku} out of stock`);
      continue;
    }

    let remaining = need;
    const locs = await locationsWithStock(row.product.id);
    for (const loc of locs) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Number(loc.on_hand));
      if (take <= 0) continue;
      // subtract already reserved in this loop by reducing remaining only
      await db.insert(stockAllocations).values({
        orderLineId: row.line.id,
        productId: row.product.id,
        locationId: loc.location_id,
        quantity: take,
        status: "reserved",
      });
      remaining -= take;
    }

    if (remaining > 0) {
      shortages.push(`${row.product.sku}: could not place ${remaining}`);
    }
  }

  if (shortages.length > 0) {
    await db
      .update(orders)
      .set({ status: "on_hold", updatedAt: new Date() })
      .where(eq(orders.id, orderId));
    await db.insert(orderStatusHistory).values({
      orderId,
      status: "on_hold",
      userId: userId ?? null,
    });
    await recordAudit({
      userId,
      action: "allocate_hold",
      entityType: "order",
      entityId: orderId,
      detail: shortages.join("; "),
    });
    return {
      status: "on_hold" as const,
      shortages,
      orderId,
    };
  }

  await db
    .update(orders)
    .set({ status: "waiting_for_picking", updatedAt: new Date() })
    .where(eq(orders.id, orderId));
  await db.insert(orderStatusHistory).values({
    orderId,
    status: "waiting_for_picking",
    userId: userId ?? null,
  });
  await recordAudit({
    userId,
    action: "allocate_ok",
    entityType: "order",
    entityId: orderId,
  });

  return { status: "waiting_for_picking" as const, shortages: [], orderId };
}

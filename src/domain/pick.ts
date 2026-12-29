import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  baskets,
  inventoryTransactions,
  locations,
  orderLines,
  orderStatusHistory,
  orders,
  pickTaskLines,
  pickTasks,
  products,
  scanEvents,
  stockAllocations,
} from "@/db/schema";
import { requireActor } from "@/domain/actor";
import { recordAudit } from "@/domain/audit";
import { availableQty } from "@/domain/stock";
import { he } from "@/i18n/he";

export async function startPick(
  orderId: string,
  basketBarcode: string,
  userId: string,
) {
  const db = getDb();
  const pickerId = requireActor(userId);

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) throw new Error("Order not found");
  if (order.status !== "waiting_for_picking") {
    throw new Error(`Order status is ${order.status}, expected waiting_for_picking`);
  }

  const [basket] = await db
    .select()
    .from(baskets)
    .where(eq(baskets.barcode, basketBarcode.trim()))
    .limit(1);
  if (!basket) throw new Error(`Basket not found: ${basketBarcode}`);

  const allocations = await db
    .select({
      allocation: stockAllocations,
      orderLine: orderLines,
      product: products,
      location: locations,
    })
    .from(stockAllocations)
    .innerJoin(orderLines, eq(stockAllocations.orderLineId, orderLines.id))
    .innerJoin(products, eq(stockAllocations.productId, products.id))
    .innerJoin(locations, eq(stockAllocations.locationId, locations.id))
    .where(
      and(
        eq(orderLines.orderId, orderId),
        eq(stockAllocations.status, "reserved"),
      ),
    );

  if (allocations.length === 0) {
    throw new Error("No reserved stock allocations for this order");
  }

  // Gift stock re-check at pick start (PRM-17)
  for (const row of allocations) {
    if (row.orderLine.type !== "gift") continue;
    const avail = await availableQty(row.product.id);
    // reserved qty is already counted against available; allow if reserved covers need
    if (avail < 0) {
      throw new Error(`Gift ${row.product.sku} out of stock at pick`);
    }
  }

  const [task] = await db
    .insert(pickTasks)
    .values({
      orderId,
      basketId: basket.id,
      pickerId,
      status: "in_progress",
      startedAt: new Date(),
    })
    .returning();

  await db.insert(pickTaskLines).values(
    allocations.map((row) => ({
      pickTaskId: task.id,
      orderLineId: row.orderLine.id,
      productId: row.product.id,
      locationId: row.location.id,
      expectedQty: row.allocation.quantity,
      pickedQty: 0,
      status: "pending" as const,
    })),
  );

  await db
    .update(orders)
    .set({ status: "in_picking", updatedAt: new Date() })
    .where(eq(orders.id, orderId));

  await db.insert(orderStatusHistory).values({
    orderId,
    status: "in_picking",
    userId: pickerId,
  });

  await recordAudit({
    userId: pickerId,
    action: "pick_start",
    entityType: "pick_task",
    entityId: task.id,
    detail: order.externalId,
  });

  return getPickTask(task.id);
}

export async function getPickTask(pickTaskId: string) {
  const db = getDb();
  const [task] = await db
    .select({
      id: pickTasks.id,
      status: pickTasks.status,
      orderId: pickTasks.orderId,
      basketId: pickTasks.basketId,
      startedAt: pickTasks.startedAt,
      completedAt: pickTasks.completedAt,
      externalId: orders.externalId,
      orderType: orders.type,
      notes: orders.notes,
      basketBarcode: baskets.barcode,
    })
    .from(pickTasks)
    .innerJoin(orders, eq(pickTasks.orderId, orders.id))
    .leftJoin(baskets, eq(pickTasks.basketId, baskets.id))
    .where(eq(pickTasks.id, pickTaskId))
    .limit(1);

  if (!task) throw new Error("Pick task not found");

  const lines = await db
    .select({
      id: pickTaskLines.id,
      expectedQty: pickTaskLines.expectedQty,
      pickedQty: pickTaskLines.pickedQty,
      locationScanned: pickTaskLines.locationScanned,
      status: pickTaskLines.status,
      productId: products.id,
      sku: products.sku,
      barcode: products.barcode,
      description: products.description,
      lineType: orderLines.type,
      locationLabel: locations.row,
      locationColumn: locations.column,
      locationBin: locations.bin,
    })
    .from(pickTaskLines)
    .innerJoin(products, eq(pickTaskLines.productId, products.id))
    .innerJoin(locations, eq(pickTaskLines.locationId, locations.id))
    .innerJoin(orderLines, eq(pickTaskLines.orderLineId, orderLines.id))
    .where(eq(pickTaskLines.pickTaskId, pickTaskId))
    .orderBy(locations.row, locations.column, locations.bin, products.sku, pickTaskLines.id);

  return {
    ...task,
    lines: lines.map((l) => ({
      ...l,
      location: `${l.locationLabel}-${l.locationColumn}-${l.locationBin}`,
    })),
  };
}

export type ScannablePickLine = {
  id: string;
  expectedQty: number;
  pickedQty: number;
  status: string;
  locationScanned?: boolean;
  sku: string;
  barcode: string;
  location: string;
};

/** The open line a scan belongs to. A product barcode or a location code is enough. */
export function matchOpenPickLine(lines: ScannablePickLine[], barcode: string): string {
  const scanned = barcode.trim();
  const open = lines.filter(
    (line) => line.status !== "short" && line.pickedQty < line.expectedQty,
  );
  const byProduct = open.filter(
    (line) => line.barcode === scanned || line.sku === scanned,
  );
  const byLocation = open.filter((line) => line.location === scanned);
  if (byProduct.length === 1) return byProduct[0].id;
  if (byProduct.length > 1) {
    const located = byProduct.filter((line) => line.locationScanned);
    // Several lines on one scanned shelf are the same units, so fill the first.
    if (new Set(located.map((line) => line.location)).size === 1) return located[0].id;
    throw new Error("יותר משורה אחת עם המוצר הזה. סרוק את המיקום.");
  }
  // One shelf scan covers every line on it, so any of them can stand for the shelf.
  const atShelf = byLocation.find((line) => !line.locationScanned) ?? byLocation[0];
  if (atShelf) return atShelf.id;
  throw new Error("הברקוד לא תואם שורה בליקוט");
}

export async function scanPickLine(input: {
  pickTaskLineId?: string;
  pickTaskId?: string;
  barcode: string;
  clientScanId: string;
  userId: string;
  /** Units confirmed by one product scan. More than one needs the manual quantity setting. */
  quantity?: number;
}) {
  const db = getDb();
  const pickerId = requireActor(input.userId);

  // Idempotent replay (NFR-6): same clientScanId returns current task
  const [prior] = await db
    .select()
    .from(inventoryTransactions)
    .where(eq(inventoryTransactions.clientScanId, input.clientScanId))
    .limit(1);
  const [priorScan] = prior
    ? []
    : await db
        .select()
        .from(scanEvents)
        .where(eq(scanEvents.clientScanId, input.clientScanId))
        .limit(1);
  if (prior || priorScan) {
    const replayLineId =
      (prior?.sourceType === "pick_task_line" ? prior.sourceId : null) ??
      priorScan?.entityId ??
      input.pickTaskLineId;
    if (replayLineId) {
      const [line] = await db
        .select({ taskId: pickTaskLines.pickTaskId })
        .from(pickTaskLines)
        .where(eq(pickTaskLines.id, replayLineId))
        .limit(1);
      if (line) return getPickTask(line.taskId);
    }
    if (input.pickTaskId) return getPickTask(input.pickTaskId);
  }

  let lineId = input.pickTaskLineId;
  if (!lineId) {
    if (!input.pickTaskId) throw new Error("Pick line not found");
    const current = await getPickTask(input.pickTaskId);
    lineId = matchOpenPickLine(current.lines, input.barcode);
  }

  const [line] = await db
    .select({
      line: pickTaskLines,
      product: products,
      task: pickTasks,
      location: locations,
    })
    .from(pickTaskLines)
    .innerJoin(products, eq(pickTaskLines.productId, products.id))
    .innerJoin(pickTasks, eq(pickTaskLines.pickTaskId, pickTasks.id))
    .innerJoin(locations, eq(pickTaskLines.locationId, locations.id))
    .where(eq(pickTaskLines.id, lineId))
    .limit(1);

  if (!line) throw new Error("Pick line not found");
  if (line.task.status !== "in_progress") {
    throw new Error("Pick task is not in progress");
  }

  const scanned = input.barcode.trim();
  const locationCode = `${line.location.row}-${line.location.column}-${line.location.bin}`;
  if (!line.line.locationScanned) {
    if (scanned !== locationCode) {
      throw new Error(`סרוק את המיקום ${locationCode} לפני המוצר`);
    }
    await db
      .update(pickTaskLines)
      .set({ locationScanned: true, updatedAt: new Date() })
      .where(
        and(
          eq(pickTaskLines.pickTaskId, line.task.id),
          eq(pickTaskLines.locationId, line.line.locationId),
        ),
      );
    return getPickTask(line.task.id);
  }
  if (scanned === locationCode) {
    return getPickTask(line.task.id);
  }
  if (scanned !== line.product.barcode && scanned !== line.product.sku) {
    throw new Error("Wrong product scan");
  }

  if (line.line.pickedQty >= line.line.expectedQty) {
    throw new Error("Line already fully picked");
  }

  const quantity = input.quantity ?? 1;
  const remaining = line.line.expectedQty - line.line.pickedQty;
  if (quantity > remaining) {
    throw new Error(he.pick.tooMany.replace("{count}", String(remaining)));
  }
  if (quantity > 1) {
    const { pickQuantityMode } = await import("@/domain/mvp");
    if ((await pickQuantityMode()) !== "manual") throw new Error(he.pick.scanEach);
  }

  const nextQty = line.line.pickedQty + quantity;
  const nextStatus = nextQty >= line.line.expectedQty ? "picked" : "pending";

  await db
    .update(pickTaskLines)
    .set({
      pickedQty: nextQty,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(pickTaskLines.id, lineId));

  await db.insert(inventoryTransactions).values({
    type: "pick",
    productId: line.product.id,
    fromLocationId: line.line.locationId,
    quantity,
    userId: pickerId,
    reason: "customer order",
    sourceType: "pick_task_line",
    sourceId: lineId,
    clientScanId: input.clientScanId,
  });

  await db
    .update(stockAllocations)
    .set({ status: nextStatus === "picked" ? "picked" : "reserved", updatedAt: new Date() })
    .where(eq(stockAllocations.orderLineId, line.line.orderLineId));

  return getPickTask(line.task.id);
}

/** R10: line complete when qty met or marked short. */
export async function markShort(
  pickTaskLineId: string,
  userId: string,
  foundQty?: number,
) {
  const db = getDb();
  const pickerId = requireActor(userId);

  const [row] = await db
    .select({
      line: pickTaskLines,
      task: pickTasks,
      product: products,
    })
    .from(pickTaskLines)
    .innerJoin(pickTasks, eq(pickTaskLines.pickTaskId, pickTasks.id))
    .innerJoin(products, eq(pickTaskLines.productId, products.id))
    .where(eq(pickTaskLines.id, pickTaskLineId))
    .limit(1);

  if (!row) throw new Error("Pick line not found");
  if (row.task.status !== "in_progress") {
    throw new Error("Pick task is not in progress");
  }
  if (row.line.pickedQty >= row.line.expectedQty) {
    throw new Error("Line already fully picked");
  }
  if (foundQty !== undefined && foundQty !== row.line.pickedQty) {
    throw new Error("הכמות שנמצאה חייבת להתאים לכמות שנסרקה");
  }

  await db
    .update(pickTaskLines)
    .set({ status: "short", updatedAt: new Date() })
    .where(eq(pickTaskLines.id, pickTaskLineId));

  // Release unpicked reservation
  const shortfall = row.line.expectedQty - row.line.pickedQty;
  const [alloc] = await db
    .select()
    .from(stockAllocations)
    .where(
      and(
        eq(stockAllocations.orderLineId, row.line.orderLineId),
        eq(stockAllocations.status, "reserved"),
      ),
    )
    .limit(1);

  if (alloc) {
    if (row.line.pickedQty > 0) {
      await db
        .update(stockAllocations)
        .set({
          quantity: row.line.pickedQty,
          status: "picked",
          updatedAt: new Date(),
        })
        .where(eq(stockAllocations.id, alloc.id));
    } else {
      await db
        .update(stockAllocations)
        .set({ status: "released", updatedAt: new Date() })
        .where(eq(stockAllocations.id, alloc.id));
    }
  }

  await db.insert(inventoryTransactions).values({
    type: "adjustment",
    productId: row.product.id,
    quantity: shortfall,
    userId: pickerId,
    reason: `${row.product.sku} חסר ${shortfall}`,
    sourceType: "pick_short",
    sourceId: pickTaskLineId,
    clientScanId: `short-ledger-${pickTaskLineId}`,
  });

  await recordAudit({
    userId: pickerId,
    action: "pick_short",
    entityType: "pick_task_line",
    entityId: pickTaskLineId,
    detail: `${row.product.sku} · חסר ${shortfall}`,
  });

  return getPickTask(row.task.id);
}

export async function completePick(pickTaskId: string, userId: string) {
  const db = getDb();
  const pickerId = requireActor(userId);
  const task = await getPickTask(pickTaskId);

  if (task.status !== "in_progress") {
    throw new Error("Pick task is not in progress");
  }

  const unfinished = task.lines.filter(
    (l) => l.status !== "short" && l.pickedQty < l.expectedQty,
  );
  if (unfinished.length > 0) {
    throw new Error("Not all lines are fully picked or marked short");
  }

  const hasShort = task.lines.some((l) => l.status === "short");
  const nextStatus = hasShort ? "on_hold" : "waiting_for_packing";

  await db
    .update(pickTasks)
    .set({
      status: "completed",
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(pickTasks.id, pickTaskId));

  await db
    .update(orders)
    .set({ status: nextStatus, updatedAt: new Date() })
    .where(eq(orders.id, task.orderId));

  await db.insert(orderStatusHistory).values({
    orderId: task.orderId,
    status: nextStatus,
    userId: pickerId,
  });

  await recordAudit({
    userId: pickerId,
    action: hasShort ? "pick_complete_short" : "pick_complete",
    entityType: "pick_task",
    entityId: pickTaskId,
  });

  return getPickTask(pickTaskId);
}

export async function cancelPick(
  pickTaskId: string,
  reason: string | undefined,
  userId: string,
) {
  const db = getDb();
  const pickerId = requireActor(userId);
  const task = await getPickTask(pickTaskId);

  if (task.status !== "in_progress" && task.status !== "open") {
    throw new Error("Pick task cannot be cancelled");
  }

  // Reverse pick ledger qty for scanned units
  for (const line of task.lines) {
    if (line.pickedQty <= 0) continue;
    await db.insert(inventoryTransactions).values({
      type: "adjustment",
      productId: line.productId,
      toLocationId: (
        await db
          .select({ locationId: pickTaskLines.locationId })
          .from(pickTaskLines)
          .where(eq(pickTaskLines.id, line.id))
          .limit(1)
      )[0]?.locationId,
      quantity: line.pickedQty,
      userId: pickerId,
      reason: reason ?? "pick cancelled — restock",
      sourceType: "pick_cancel",
      sourceId: pickTaskId,
      clientScanId: `cancel-pick-${line.id}-${Date.now()}`,
    });
  }

  const lineRows = await db
    .select()
    .from(pickTaskLines)
    .where(eq(pickTaskLines.pickTaskId, pickTaskId));

  for (const line of lineRows) {
    await db
      .update(stockAllocations)
      .set({ status: "released", updatedAt: new Date() })
      .where(eq(stockAllocations.orderLineId, line.orderLineId));
  }

  await db
    .update(pickTasks)
    .set({ status: "cancelled", updatedAt: new Date(), completedAt: new Date() })
    .where(eq(pickTasks.id, pickTaskId));

  await db
    .update(orders)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(eq(orders.id, task.orderId));

  await db.insert(orderStatusHistory).values({
    orderId: task.orderId,
    status: "cancelled",
    userId: pickerId,
  });

  await recordAudit({
    userId: pickerId,
    action: "pick_cancel",
    entityType: "pick_task",
    entityId: pickTaskId,
    detail: reason,
  });

  return getPickTask(pickTaskId);
}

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
  stockAllocations,
  users,
} from "@/db/schema";

async function defaultPickerId() {
  const db = getDb();
  const [picker] = await db
    .select()
    .from(users)
    .where(eq(users.email, "rotem@playsmart.local"))
    .limit(1);
  if (!picker) throw new Error("Picker user missing — run npm run db:seed");
  return picker.id;
}

export async function startPick(orderId: string, basketBarcode: string) {
  const db = getDb();
  const pickerId = await defaultPickerId();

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

  for (const row of allocations) {
    await db.insert(pickTaskLines).values({
      pickTaskId: task.id,
      orderLineId: row.orderLine.id,
      productId: row.product.id,
      locationId: row.location.id,
      expectedQty: row.allocation.quantity,
      pickedQty: 0,
      status: "pending",
    });
  }

  await db
    .update(orders)
    .set({ status: "in_picking", updatedAt: new Date() })
    .where(eq(orders.id, orderId));

  await db.insert(orderStatusHistory).values({
    orderId,
    status: "in_picking",
    userId: pickerId,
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
      status: pickTaskLines.status,
      productId: products.id,
      sku: products.sku,
      barcode: products.barcode,
      description: products.description,
      locationLabel: locations.row,
      locationColumn: locations.column,
      locationBin: locations.bin,
    })
    .from(pickTaskLines)
    .innerJoin(products, eq(pickTaskLines.productId, products.id))
    .innerJoin(locations, eq(pickTaskLines.locationId, locations.id))
    .where(eq(pickTaskLines.pickTaskId, pickTaskId));

  return {
    ...task,
    lines: lines.map((l) => ({
      ...l,
      location: `${l.locationLabel}-${l.locationColumn}-${l.locationBin}`,
    })),
  };
}

export async function scanPickLine(input: {
  pickTaskLineId: string;
  barcode: string;
  clientScanId: string;
}) {
  const db = getDb();
  const pickerId = await defaultPickerId();

  const [line] = await db
    .select({
      line: pickTaskLines,
      product: products,
      task: pickTasks,
    })
    .from(pickTaskLines)
    .innerJoin(products, eq(pickTaskLines.productId, products.id))
    .innerJoin(pickTasks, eq(pickTaskLines.pickTaskId, pickTasks.id))
    .where(eq(pickTaskLines.id, input.pickTaskLineId))
    .limit(1);

  if (!line) throw new Error("Pick line not found");
  if (line.task.status !== "in_progress") {
    throw new Error("Pick task is not in progress");
  }

  const scanned = input.barcode.trim();
  if (scanned !== line.product.barcode && scanned !== line.product.sku) {
    throw new Error("Wrong product scan");
  }

  if (line.line.pickedQty >= line.line.expectedQty) {
    throw new Error("Line already fully picked");
  }

  const nextQty = line.line.pickedQty + 1;
  const nextStatus = nextQty >= line.line.expectedQty ? "picked" : "pending";

  await db
    .update(pickTaskLines)
    .set({
      pickedQty: nextQty,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(pickTaskLines.id, input.pickTaskLineId));

  await db.insert(inventoryTransactions).values({
    type: "pick",
    productId: line.product.id,
    fromLocationId: line.line.locationId,
    quantity: 1,
    userId: pickerId,
    reason: "customer order",
    sourceType: "pick_task_line",
    sourceId: input.pickTaskLineId,
    clientScanId: input.clientScanId,
  });

  await db
    .update(stockAllocations)
    .set({ status: nextStatus === "picked" ? "picked" : "reserved", updatedAt: new Date() })
    .where(eq(stockAllocations.orderLineId, line.line.orderLineId));

  return getPickTask(line.task.id);
}

export async function completePick(pickTaskId: string) {
  const db = getDb();
  const pickerId = await defaultPickerId();
  const task = await getPickTask(pickTaskId);

  if (task.status !== "in_progress") {
    throw new Error("Pick task is not in progress");
  }

  const unfinished = task.lines.filter((l) => l.pickedQty < l.expectedQty);
  if (unfinished.length > 0) {
    throw new Error("Not all lines are fully picked");
  }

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
    .set({ status: "waiting_for_packing", updatedAt: new Date() })
    .where(eq(orders.id, task.orderId));

  await db.insert(orderStatusHistory).values({
    orderId: task.orderId,
    status: "waiting_for_packing",
    userId: pickerId,
  });

  return getPickTask(pickTaskId);
}

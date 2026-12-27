import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  auditEvents,
  inventoryTransactions,
  orderLines,
  orderStatusHistory,
  orders,
  packTaskLines,
  packTasks,
  parcels,
  pickTaskLines,
  pickTasks,
  stockAllocations,
} from "@/db/schema";
import { reversibleAuditAction } from "@/domain/audit-privilege";
import { he } from "@/i18n/he";
import { recordAudit } from "@/domain/audit";

export { canUndoAudit, reversibleAuditAction } from "@/domain/audit-privilege";

type OrderStatus =
  | "new"
  | "awaiting_stock"
  | "waiting_for_picking"
  | "in_picking"
  | "waiting_for_packing"
  | "in_packing"
  | "labeled"
  | "handed_to_carrier"
  | "on_hold"
  | "cancelled";

export async function undoAuditEvent(eventId: string, userId: string) {
  const db = getDb();
  const [event] = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.id, eventId))
    .limit(1);
  if (!event) throw new Error("הרשומה לא נמצאה");
  if (event.action === "audit_undo") throw new Error("ביטול לא מתבטל");
  if (!reversibleAuditAction(event.action)) {
    throw new Error("אין מה לבטל ברשומה הזו");
  }

  const [already] = await db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(
      and(eq(auditEvents.action, "audit_undo"), eq(auditEvents.entityId, event.id)),
    )
    .limit(1);
  if (already) throw new Error("הרשומה כבר בוטלה");

  await reverseEvent(event, userId);

  const actions = he.audit.actions as Record<string, string>;
  const label = actions[event.action] ?? event.action;
  await recordAudit({
    userId,
    action: "audit_undo",
    entityType: "audit_event",
    entityId: event.id,
    detail: event.detail ? `${label} · ${event.detail}` : label,
  });
}

async function reverseEvent(
  event: {
    id: string;
    action: string;
    entityId: string | null;
    detail: string | null;
  },
  userId: string,
) {
  const entityId = event.entityId;
  if (!entityId) throw new Error("אין מה לבטל ברשומה הזו");
  switch (event.action) {
    case "order_created":
      return undoOrderCreated(entityId, userId);
    case "allocate_ok":
      return undoAllocate(entityId, userId);
    case "pick_start":
      return undoPickStart(entityId, event.id, userId);
    case "pick_short":
      return undoPickShort(entityId);
    case "pick_complete":
    case "pick_complete_short":
      return undoPickComplete(entityId, userId);
    case "pick_cancel":
      return undoPickCancel(entityId, event.id, userId);
    case "pack_start":
      return undoPackStart(entityId, userId);
    case "pack_complete":
      return undoPackComplete(entityId, userId);
    case "pack_exception":
      return undoPackException(entityId, userId);
    case "stock_adjusted": {
      const { undoStockAdjustment } = await import("@/domain/mvp");
      await undoStockAdjustment(entityId, userId);
      break;
    }
    case "handover":
      return undoHandover(entityId, userId);
    default:
      throw new Error("אין מה לבטל ברשומה הזו");
  }
}

async function setOrderStatus(orderId: string, status: OrderStatus, userId: string) {
  const db = getDb();
  await db
    .update(orders)
    .set({ status, updatedAt: new Date() })
    .where(eq(orders.id, orderId));
  await db.insert(orderStatusHistory).values({ orderId, status, userId });
}

async function releaseOrderAllocations(orderId: string) {
  const db = getDb();
  const lines = await db
    .select({ id: orderLines.id })
    .from(orderLines)
    .where(eq(orderLines.orderId, orderId));
  for (const line of lines) {
    await db
      .update(stockAllocations)
      .set({ status: "released", updatedAt: new Date() })
      .where(eq(stockAllocations.orderLineId, line.id));
  }
}

async function blockingPick(orderId: string) {
  const db = getDb();
  const rows = await db
    .select({ status: pickTasks.status })
    .from(pickTasks)
    .where(eq(pickTasks.orderId, orderId));
  return rows.some(
    (row) => row.status === "open" || row.status === "in_progress" || row.status === "completed",
  );
}

async function blockingPack(orderId: string) {
  const db = getDb();
  const rows = await db
    .select({ status: packTasks.status })
    .from(packTasks)
    .where(eq(packTasks.orderId, orderId));
  return rows.some((row) => row.status !== "cancelled");
}

async function undoOrderCreated(orderId: string, userId: string) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new Error("ההזמנה לא נמצאה");
  if (!["new", "awaiting_stock", "waiting_for_picking"].includes(order.status)) {
    throw new Error("ההזמנה כבר התקדמה. בטל קודם את הפעולה המאוחרת.");
  }
  if (await blockingPick(orderId)) {
    throw new Error("הליקוט כבר התחיל. בטל קודם את הליקוט.");
  }
  await releaseOrderAllocations(orderId);
  await setOrderStatus(orderId, "cancelled", userId);
}

async function undoAllocate(orderId: string, userId: string) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new Error("ההזמנה לא נמצאה");
  if (order.status !== "waiting_for_picking") {
    throw new Error("ההקצאה כבר לא במצב שאפשר לבטל");
  }
  if (await blockingPick(orderId)) {
    throw new Error("הליקוט כבר התחיל. בטל קודם את הליקוט.");
  }
  await releaseOrderAllocations(orderId);
  await setOrderStatus(orderId, "awaiting_stock", userId);
}

async function restockPicked(taskId: string, eventId: string, userId: string) {
  const db = getDb();
  const lines = await db
    .select()
    .from(pickTaskLines)
    .where(eq(pickTaskLines.pickTaskId, taskId));
  for (const line of lines) {
    if (line.pickedQty <= 0) continue;
    await db.insert(inventoryTransactions).values({
      type: "adjustment",
      productId: line.productId,
      toLocationId: line.locationId,
      quantity: line.pickedQty,
      userId,
      reason: "audit undo — restock",
      sourceType: "audit_undo",
      sourceId: eventId,
      clientScanId: `undo-restock-${eventId}-${line.id}`,
    });
  }
  return lines;
}

async function restoreAllocations(
  lines: Array<{
    orderLineId: string;
    expectedQty: number;
    pickedQty: number;
    status: string;
  }>,
) {
  const db = getDb();
  for (const line of lines) {
    let status: "reserved" | "picked" | "released" = "reserved";
    let quantity = line.expectedQty;
    if (line.status === "short") {
      if (line.pickedQty > 0) {
        status = "picked";
        quantity = line.pickedQty;
      } else {
        status = "released";
      }
    } else if (line.pickedQty >= line.expectedQty) {
      status = "picked";
    }
    await db
      .update(stockAllocations)
      .set({ status, quantity, updatedAt: new Date() })
      .where(eq(stockAllocations.orderLineId, line.orderLineId));
  }
}

async function undoPickStart(taskId: string, eventId: string, userId: string) {
  const db = getDb();
  const [task] = await db.select().from(pickTasks).where(eq(pickTasks.id, taskId)).limit(1);
  if (!task) throw new Error("הליקוט לא נמצא");
  if (task.status !== "in_progress") {
    throw new Error("הליקוט כבר הסתיים. בטל קודם את הפעולה המאוחרת.");
  }
  if (await blockingPack(task.orderId)) {
    throw new Error("אריזה כבר התחילה. בטל קודם את האריזה.");
  }
  const lines = await restockPicked(taskId, eventId, userId);
  for (const line of lines) {
    await db
      .update(stockAllocations)
      .set({
        status: "reserved",
        quantity: line.expectedQty,
        updatedAt: new Date(),
      })
      .where(eq(stockAllocations.orderLineId, line.orderLineId));
  }
  await db
    .update(pickTasks)
    .set({ status: "cancelled", completedAt: new Date(), updatedAt: new Date() })
    .where(eq(pickTasks.id, taskId));
  await setOrderStatus(task.orderId, "waiting_for_picking", userId);
}

async function undoPickShort(lineId: string) {
  const db = getDb();
  const [line] = await db
    .select()
    .from(pickTaskLines)
    .where(eq(pickTaskLines.id, lineId))
    .limit(1);
  if (!line) throw new Error("שורת הליקוט לא נמצאה");
  const [task] = await db
    .select()
    .from(pickTasks)
    .where(eq(pickTasks.id, line.pickTaskId))
    .limit(1);
  if (!task || task.status !== "in_progress") {
    throw new Error("הליקוט כבר לא פתוח. בטל קודם את הפעולה המאוחרת.");
  }
  if (line.status !== "short") throw new Error("השורה כבר לא מסומנת כחסר");
  await db
    .update(pickTaskLines)
    .set({ status: "pending", updatedAt: new Date() })
    .where(eq(pickTaskLines.id, lineId));
  await db
    .update(stockAllocations)
    .set({
      status: "reserved",
      quantity: line.expectedQty,
      updatedAt: new Date(),
    })
    .where(eq(stockAllocations.orderLineId, line.orderLineId));
}

async function undoPickComplete(taskId: string, userId: string) {
  const db = getDb();
  const [task] = await db.select().from(pickTasks).where(eq(pickTasks.id, taskId)).limit(1);
  if (!task) throw new Error("הליקוט לא נמצא");
  if (task.status !== "completed") throw new Error("הליקוט כבר לא מסומן כהושלם");
  if (await blockingPack(task.orderId)) {
    throw new Error("אריזה כבר התחילה. בטל קודם את האריזה.");
  }
  await db
    .update(pickTasks)
    .set({ status: "in_progress", completedAt: null, updatedAt: new Date() })
    .where(eq(pickTasks.id, taskId));
  await setOrderStatus(task.orderId, "in_picking", userId);
}

async function undoPickCancel(taskId: string, eventId: string, userId: string) {
  const db = getDb();
  const [task] = await db.select().from(pickTasks).where(eq(pickTasks.id, taskId)).limit(1);
  if (!task) throw new Error("הליקוט לא נמצא");
  if (task.status !== "cancelled") throw new Error("הליקוט כבר לא מבוטל");
  const [order] = await db.select().from(orders).where(eq(orders.id, task.orderId)).limit(1);
  if (!order || order.status !== "cancelled") {
    throw new Error("ההזמנה כבר לא מבוטלת");
  }
  const lines = await db
    .select()
    .from(pickTaskLines)
    .where(eq(pickTaskLines.pickTaskId, taskId));
  for (const line of lines) {
    if (line.pickedQty <= 0) continue;
    await db.insert(inventoryTransactions).values({
      type: "pick",
      productId: line.productId,
      fromLocationId: line.locationId,
      quantity: line.pickedQty,
      userId,
      reason: "audit undo — restore cancelled pick",
      sourceType: "audit_undo",
      sourceId: eventId,
      clientScanId: `undo-cancel-${eventId}-${line.id}`,
    });
  }
  await restoreAllocations(lines);
  await db
    .update(pickTasks)
    .set({ status: "in_progress", completedAt: null, updatedAt: new Date() })
    .where(eq(pickTasks.id, taskId));
  await setOrderStatus(task.orderId, "in_picking", userId);
}

async function undoPackStart(taskId: string, userId: string) {
  const db = getDb();
  const [task] = await db.select().from(packTasks).where(eq(packTasks.id, taskId)).limit(1);
  if (!task) throw new Error("האריזה לא נמצאה");
  if (task.status !== "in_progress") {
    throw new Error("האריזה כבר הסתיימה. בטל קודם את הפעולה המאוחרת.");
  }
  const lines = await db
    .select()
    .from(packTaskLines)
    .where(eq(packTaskLines.packTaskId, taskId));
  if (lines.some((line) => line.scannedQty > 0)) {
    throw new Error("כבר נסרקו פריטים באריזה");
  }
  await db
    .update(packTasks)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(eq(packTasks.id, taskId));
  await setOrderStatus(task.orderId, "waiting_for_packing", userId);
}

async function undoPackComplete(taskId: string, userId: string) {
  const db = getDb();
  const [task] = await db.select().from(packTasks).where(eq(packTasks.id, taskId)).limit(1);
  if (!task) throw new Error("האריזה לא נמצאה");
  if (task.status !== "completed") throw new Error("האריזה כבר לא מסומנת כהושלמה");
  const [parcel] = await db
    .select()
    .from(parcels)
    .where(eq(parcels.packTaskId, taskId))
    .limit(1);
  if (parcel && parcel.status !== "labeled") {
    throw new Error("החבילה כבר נמסרה. בטל קודם את המסירה.");
  }
  if (parcel) await db.delete(parcels).where(eq(parcels.id, parcel.id));
  await db
    .update(packTasks)
    .set({ status: "in_progress", completedAt: null, updatedAt: new Date() })
    .where(eq(packTasks.id, taskId));
  await setOrderStatus(task.orderId, "in_packing", userId);
}

async function undoPackException(taskId: string, userId: string) {
  const db = getDb();
  const [task] = await db.select().from(packTasks).where(eq(packTasks.id, taskId)).limit(1);
  if (!task) throw new Error("האריזה לא נמצאה");
  if (task.status !== "exception") throw new Error("האריזה כבר לא בחריגה");
  const [order] = await db.select().from(orders).where(eq(orders.id, task.orderId)).limit(1);
  if (!order || order.status !== "on_hold") {
    throw new Error("ההזמנה כבר לא בהחזקה");
  }
  await db
    .update(packTasks)
    .set({ status: "in_progress", cancelReason: null, updatedAt: new Date() })
    .where(eq(packTasks.id, taskId));
  await setOrderStatus(task.orderId, "in_packing", userId);
}

async function undoHandover(parcelId: string, userId: string) {
  const db = getDb();
  const [parcel] = await db.select().from(parcels).where(eq(parcels.id, parcelId)).limit(1);
  if (!parcel) throw new Error("החבילה לא נמצאה");
  if (parcel.status !== "handed_over") throw new Error("החבילה כבר לא מסומנת כנמסרה");
  await db
    .update(parcels)
    .set({ status: "labeled", handoverAt: null, updatedAt: new Date() })
    .where(eq(parcels.id, parcelId));
  await setOrderStatus(parcel.orderId, "labeled", userId);
}

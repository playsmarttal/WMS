import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  auditEvents,
  channels,
  inventoryTransactions,
  orderLines,
  orderStatusHistory,
  orders,
  packTasks,
  parcels,
  pickTaskLines,
  pickTasks,
  stockAllocations,
} from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { he } from "@/i18n/he";

export type HoldKind = "short_pick" | "pack_exception" | "queue";

type OrderStatus =
  | "waiting_for_picking"
  | "in_picking"
  | "waiting_for_packing"
  | "in_packing"
  | "on_hold"
  | "cancelled";

/** Where an on-hold order goes when ops releases it. */
export function holdKind(input: {
  packStatus: string | null;
  pickStatus: string | null;
}): HoldKind {
  if (input.packStatus === "exception") return "pack_exception";
  if (input.pickStatus === "completed") return "short_pick";
  return "queue";
}

function explanationOf(value: string) {
  const text = value.trim();
  if (!text) throw new Error(he.ops.explainRequired);
  return text;
}

async function heldOrder(orderId: string) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) throw new Error(he.ops.holdMissing);
  if (order.status !== "on_hold") throw new Error(he.ops.holdNotHeld);
  return order;
}

async function latestPick(orderId: string) {
  const db = getDb();
  const [pick] = await db
    .select()
    .from(pickTasks)
    .where(eq(pickTasks.orderId, orderId))
    .orderBy(desc(pickTasks.createdAt))
    .limit(1);
  return pick ?? null;
}

async function latestPack(orderId: string) {
  const db = getDb();
  const [pack] = await db
    .select()
    .from(packTasks)
    .where(eq(packTasks.orderId, orderId))
    .orderBy(desc(packTasks.createdAt))
    .limit(1);
  return pack ?? null;
}

async function setStatus(orderId: string, status: OrderStatus, userId: string) {
  const db = getDb();
  await db
    .update(orders)
    .set({ status, updatedAt: new Date() })
    .where(eq(orders.id, orderId));
  await db.insert(orderStatusHistory).values({ orderId, status, userId });
}

export async function listOpsBoard() {
  const db = getDb();
  const held = await db
    .select({
      id: orders.id,
      externalId: orders.externalId,
      notes: orders.notes,
      recipientName: orders.recipientName,
      shipCity: orders.shipCity,
      channelName: channels.name,
      type: orders.type,
    })
    .from(orders)
    .innerJoin(channels, eq(orders.channelId, channels.id))
    .where(eq(orders.status, "on_hold"))
    .orderBy(desc(orders.updatedAt));

  const ids = held.map((row) => row.id);
  const picks = ids.length
    ? await db
        .select({
          orderId: pickTasks.orderId,
          status: pickTasks.status,
          createdAt: pickTasks.createdAt,
        })
        .from(pickTasks)
        .where(inArray(pickTasks.orderId, ids))
        .orderBy(desc(pickTasks.createdAt))
    : [];
  const packs = ids.length
    ? await db
        .select({
          orderId: packTasks.orderId,
          status: packTasks.status,
          createdAt: packTasks.createdAt,
        })
        .from(packTasks)
        .where(inArray(packTasks.orderId, ids))
        .orderBy(desc(packTasks.createdAt))
    : [];
  const explains = ids.length
    ? await db
        .select({
          entityId: auditEvents.entityId,
          detail: auditEvents.detail,
          createdAt: auditEvents.createdAt,
        })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.action, "ops_hold_explain"),
            inArray(auditEvents.entityId, ids),
          ),
        )
        .orderBy(desc(auditEvents.createdAt))
    : [];

  const latest = <T extends { createdAt: Date }>(
    rows: T[],
    key: (row: T) => string | null,
  ) => {
    const map = new Map<string, T>();
    for (const row of rows) {
      const id = key(row);
      if (!id || map.has(id)) continue;
      map.set(id, row);
    }
    return map;
  };
  const pickByOrder = latest(picks, (row) => row.orderId);
  const packByOrder = latest(packs, (row) => row.orderId);
  const explainByOrder = latest(explains, (row) => row.entityId);

  const holds = held.map((row) => {
    const pick = pickByOrder.get(row.id);
    const pack = packByOrder.get(row.id);
    const explained = explainByOrder.get(row.id);
    return {
      ...row,
      kind: holdKind({
        packStatus: pack?.status ?? null,
        pickStatus: pick?.status ?? null,
      }),
      explanation: explained?.detail ?? row.notes,
    };
  });

  const recent = await db
    .select({
      id: orders.id,
      externalId: orders.externalId,
      status: orders.status,
      channelName: channels.name,
      shipCity: orders.shipCity,
      type: orders.type,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(channels, eq(orders.channelId, channels.id))
    .orderBy(desc(orders.createdAt))
    .limit(12);

  return { holds, recent };
}

export async function explainHold(
  orderId: string,
  explanation: string,
  userId: string,
) {
  const text = explanationOf(explanation);
  await heldOrder(orderId);
  await recordAudit({
    userId,
    action: "ops_hold_explain",
    entityType: "order",
    entityId: orderId,
    detail: text,
  });
  return listOpsBoard();
}

export async function releaseHold(
  orderId: string,
  explanation: string,
  userId: string,
) {
  const text = explanationOf(explanation);
  const order = await heldOrder(orderId);
  const pick = await latestPick(order.id);
  const pack = await latestPack(order.id);
  const kind = holdKind({
    packStatus: pack?.status ?? null,
    pickStatus: pick?.status ?? null,
  });
  const db = getDb();

  if (kind === "pack_exception" && pack) {
    await db
      .update(packTasks)
      .set({ status: "in_progress", cancelReason: null, updatedAt: new Date() })
      .where(eq(packTasks.id, pack.id));
    await setStatus(order.id, "in_packing", userId);
  } else if (kind === "short_pick") {
    await setStatus(order.id, "waiting_for_packing", userId);
  } else {
    const lines = await db
      .select({ id: orderLines.id })
      .from(orderLines)
      .where(eq(orderLines.orderId, order.id));
    for (const line of lines) {
      await db
        .update(stockAllocations)
        .set({ status: "reserved", updatedAt: new Date() })
        .where(
          and(
            eq(stockAllocations.orderLineId, line.id),
            eq(stockAllocations.status, "released"),
          ),
        );
    }
    await setStatus(order.id, "waiting_for_picking", userId);
  }

  await recordAudit({
    userId,
    action: "ops_hold_release",
    entityType: "order",
    entityId: order.id,
    detail: text,
  });
  return listOpsBoard();
}

export async function cancelHold(
  orderId: string,
  explanation: string,
  userId: string,
) {
  const text = explanationOf(explanation);
  const order = await heldOrder(orderId);
  const db = getDb();

  const [parcel] = await db
    .select({ id: parcels.id })
    .from(parcels)
    .where(eq(parcels.orderId, order.id))
    .limit(1);
  if (parcel) throw new Error(he.ops.holdHasLabel);

  const tasks = await db
    .select()
    .from(pickTasks)
    .where(eq(pickTasks.orderId, order.id));
  for (const task of tasks) {
    const lines = await db
      .select()
      .from(pickTaskLines)
      .where(eq(pickTaskLines.pickTaskId, task.id));
    for (const line of lines) {
      if (line.pickedQty <= 0) continue;
      await db.insert(inventoryTransactions).values({
        type: "adjustment",
        productId: line.productId,
        toLocationId: line.locationId,
        quantity: line.pickedQty,
        userId,
        reason: he.ops.restockReason,
        sourceType: "ops_hold_cancel",
        sourceId: order.id,
        clientScanId: `hold-cancel-${order.id}-${line.id}`,
      });
    }
    if (task.status === "open" || task.status === "in_progress") {
      await db
        .update(pickTasks)
        .set({ status: "cancelled", completedAt: new Date(), updatedAt: new Date() })
        .where(eq(pickTasks.id, task.id));
    }
  }

  const packs = await db
    .select()
    .from(packTasks)
    .where(eq(packTasks.orderId, order.id));
  for (const pack of packs) {
    if (pack.status === "completed") continue;
    await db
      .update(packTasks)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(packTasks.id, pack.id));
  }

  const lines = await db
    .select({ id: orderLines.id })
    .from(orderLines)
    .where(eq(orderLines.orderId, order.id));
  for (const line of lines) {
    await db
      .update(stockAllocations)
      .set({ status: "released", updatedAt: new Date() })
      .where(eq(stockAllocations.orderLineId, line.id));
  }

  await setStatus(order.id, "cancelled", userId);
  await recordAudit({
    userId,
    action: "ops_hold_cancel",
    entityType: "order",
    entityId: order.id,
    detail: text,
  });
  return listOpsBoard();
}

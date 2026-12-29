import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  baskets,
  deadLetters,
  inventoryTransactions,
  orderLines,
  orderStatusHistory,
  orders,
  packTaskLines,
  packTasks,
  parcels,
  pickTaskLines,
  pickTasks,
  products,
  stations,
} from "@/db/schema";
import { requireActor } from "@/domain/actor";
import { recordAudit } from "@/domain/audit";
import { suggestBoxForPack } from "@/domain/boxes";
import { he } from "@/i18n/he";
import { requestShippingLabel } from "@/lib/service-clients";

async function defaultStationId() {
  const db = getDb();
  const [station] = await db.select().from(stations).limit(1);
  if (!station) throw new Error("Station missing — run npm run db:seed");
  return station.id;
}

export async function listPackQueue() {
  const db = getDb();
  const waiting = await db
    .select({
      id: orders.id,
      externalId: orders.externalId,
      type: orders.type,
      recipientName: orders.recipientName,
      shipCity: orders.shipCity,
      notes: orders.notes,
      basketBarcode: baskets.barcode,
    })
    .from(orders)
    .innerJoin(pickTasks, eq(pickTasks.orderId, orders.id))
    .innerJoin(baskets, eq(pickTasks.basketId, baskets.id))
    .where(
      and(eq(orders.status, "waiting_for_packing"), eq(pickTasks.status, "completed")),
    )
    .orderBy(
      sql`case when ${orders.type} = 'same_day' then 0 else 1 end`,
      asc(orders.createdAt),
    );
  const active = await db
    .select({
      id: orders.id,
      externalId: orders.externalId,
      type: orders.type,
      recipientName: orders.recipientName,
      shipCity: orders.shipCity,
      notes: orders.notes,
      basketBarcode: baskets.barcode,
      packTaskId: packTasks.id,
    })
    .from(orders)
    .innerJoin(packTasks, eq(packTasks.orderId, orders.id))
    .innerJoin(baskets, eq(packTasks.basketId, baskets.id))
    .where(and(eq(orders.status, "in_packing"), eq(packTasks.status, "in_progress")))
    .orderBy(desc(packTasks.startedAt));
  return [
    ...active.map((row) => ({ ...row, packing: true })),
    ...waiting.map((row) => ({ ...row, packTaskId: null as string | null, packing: false })),
  ];
}

export async function startPack(basketBarcode: string, userId: string, orderId?: string) {
  const db = getDb();
  const packerId = requireActor(userId);
  const stationId = await defaultStationId();

  const [basket] = await db
    .select()
    .from(baskets)
    .where(eq(baskets.barcode, basketBarcode.trim()))
    .limit(1);
  if (!basket) throw new Error(`Basket not found: ${basketBarcode}`);

  const [pick] = await db
    .select({
      task: pickTasks,
      order: orders,
    })
    .from(pickTasks)
    .innerJoin(orders, eq(pickTasks.orderId, orders.id))
    .where(
      and(
        eq(pickTasks.basketId, basket.id),
        eq(pickTasks.status, "completed"),
        eq(orders.status, "waiting_for_packing"),
        ...(orderId ? [eq(orders.id, orderId)] : []),
      ),
    )
    .orderBy(desc(pickTasks.completedAt))
    .limit(1);

  if (!pick) {
    const [openPack] = await db
      .select({ id: packTasks.id })
      .from(packTasks)
      .innerJoin(orders, eq(packTasks.orderId, orders.id))
      .where(
        and(
          eq(packTasks.basketId, basket.id),
          eq(packTasks.status, "in_progress"),
          eq(orders.status, "in_packing"),
          ...(orderId ? [eq(orders.id, orderId)] : []),
        ),
      )
      .orderBy(desc(packTasks.startedAt))
      .limit(1);
    if (openPack) return getPackTask(openPack.id);
    throw new Error("No completed pick waiting for packing on this basket");
  }

  const pickedLines = await db
    .select({
      line: pickTaskLines,
      product: products,
    })
    .from(pickTaskLines)
    .innerJoin(products, eq(pickTaskLines.productId, products.id))
    .where(eq(pickTaskLines.pickTaskId, pick.task.id));

  const [packTask] = await db
    .insert(packTasks)
    .values({
      orderId: pick.order.id,
      basketId: basket.id,
      packerId,
      stationId,
      status: "in_progress",
      startedAt: new Date(),
    })
    .returning();

  for (const row of pickedLines) {
    await db.insert(packTaskLines).values({
      packTaskId: packTask.id,
      orderLineId: row.line.orderLineId,
      productId: row.product.id,
      expectedQty: row.line.pickedQty,
      scannedQty: 0,
      status: "pending",
    });
  }

  await db
    .update(orders)
    .set({ status: "in_packing", updatedAt: new Date() })
    .where(eq(orders.id, pick.order.id));

  await db.insert(orderStatusHistory).values({
    orderId: pick.order.id,
    status: "in_packing",
    userId: packerId,
  });

  await recordAudit({
    userId: packerId,
    action: "pack_start",
    entityType: "pack_task",
    entityId: packTask.id,
    detail: pick.order.externalId,
  });

  return getPackTask(packTask.id);
}

export async function cancelPack(packTaskId: string, userId: string) {
  const db = getDb();
  const packerId = requireActor(userId);
  const task = await getPackTask(packTaskId);
  if (task.status !== "in_progress") {
    throw new Error(he.pack.cancelBlocked);
  }

  await db
    .update(packTasks)
    .set({
      status: "cancelled",
      cancelReason: "returned to packing queue",
      updatedAt: new Date(),
    })
    .where(eq(packTasks.id, packTaskId));

  await db
    .update(orders)
    .set({ status: "waiting_for_packing", updatedAt: new Date() })
    .where(eq(orders.id, task.orderId));

  await db.insert(orderStatusHistory).values({
    orderId: task.orderId,
    status: "waiting_for_packing",
    userId: packerId,
  });

  await recordAudit({
    userId: packerId,
    action: "pack_cancel",
    entityType: "pack_task",
    entityId: packTaskId,
    detail: task.externalId,
  });

  return getPackTask(packTaskId);
}

export async function getPackTask(packTaskId: string) {
  const db = getDb();
  const [task] = await db
    .select({
      id: packTasks.id,
      status: packTasks.status,
      orderId: packTasks.orderId,
      startedAt: packTasks.startedAt,
      completedAt: packTasks.completedAt,
      externalId: orders.externalId,
      notes: orders.notes,
      deliveryMethod: orders.deliveryMethod,
      deliveryInstruction: orders.deliveryInstruction,
      recipientName: orders.recipientName,
      recipientPhone: orders.recipientPhone,
      shipStreet: orders.shipStreet,
      shipHouseNumber: orders.shipHouseNumber,
      shipFloor: orders.shipFloor,
      shipApartment: orders.shipApartment,
      shipCity: orders.shipCity,
      basketBarcode: baskets.barcode,
    })
    .from(packTasks)
    .innerJoin(orders, eq(packTasks.orderId, orders.id))
    .leftJoin(baskets, eq(packTasks.basketId, baskets.id))
    .where(eq(packTasks.id, packTaskId))
    .limit(1);

  if (!task) throw new Error("Pack task not found");

  const lines = await db
    .select({
      id: packTaskLines.id,
      expectedQty: packTaskLines.expectedQty,
      scannedQty: packTaskLines.scannedQty,
      status: packTaskLines.status,
      sku: products.sku,
      barcode: products.barcode,
      description: products.description,
      lineType: orderLines.type,
      lengthCm: products.lengthCm,
      widthCm: products.widthCm,
      heightCm: products.heightCm,
    })
    .from(packTaskLines)
    .innerJoin(products, eq(packTaskLines.productId, products.id))
    .innerJoin(orderLines, eq(packTaskLines.orderLineId, orderLines.id))
    .where(eq(packTaskLines.packTaskId, packTaskId));

  const [parcel] = await db
    .select()
    .from(parcels)
    .where(eq(parcels.packTaskId, packTaskId))
    .limit(1);

  const box = await suggestBoxForPack(packTaskId);

  return { ...task, lines, parcel: parcel ?? null, box };
}

export async function scanPackLine(input: {
  packTaskLineId: string;
  barcode: string;
  clientScanId: string;
  userId: string;
}) {
  const db = getDb();
  const packerId = requireActor(input.userId);
  const stationId = await defaultStationId();

  const [prior] = await db
    .select()
    .from(inventoryTransactions)
    .where(eq(inventoryTransactions.clientScanId, input.clientScanId))
    .limit(1);
  if (prior) {
    const [line] = await db
      .select({ taskId: packTaskLines.packTaskId })
      .from(packTaskLines)
      .where(eq(packTaskLines.id, input.packTaskLineId))
      .limit(1);
    if (line) return getPackTask(line.taskId);
  }

  const [row] = await db
    .select({
      line: packTaskLines,
      product: products,
      task: packTasks,
    })
    .from(packTaskLines)
    .innerJoin(products, eq(packTaskLines.productId, products.id))
    .innerJoin(packTasks, eq(packTaskLines.packTaskId, packTasks.id))
    .where(eq(packTaskLines.id, input.packTaskLineId))
    .limit(1);

  if (!row) throw new Error("Pack line not found");
  if (row.task.status !== "in_progress") {
    throw new Error("Pack task is not in progress");
  }

  const scanned = input.barcode.trim();
  if (scanned !== row.product.barcode && scanned !== row.product.sku) {
    await db
      .update(packTaskLines)
      .set({ status: "mismatch", updatedAt: new Date() })
      .where(eq(packTaskLines.id, input.packTaskLineId));
    await recordAudit({
      userId: packerId,
      action: "pack_mismatch",
      entityType: "pack_task_line",
      entityId: input.packTaskLineId,
      detail: scanned,
    });
    throw new Error("Wrong product scan");
  }

  if (row.line.scannedQty >= row.line.expectedQty) {
    throw new Error("Line already fully verified");
  }

  const nextQty = row.line.scannedQty + 1;
  const nextStatus = nextQty >= row.line.expectedQty ? "verified" : "pending";

  await db
    .update(packTaskLines)
    .set({
      scannedQty: nextQty,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(packTaskLines.id, input.packTaskLineId));

  await db.insert(inventoryTransactions).values({
    type: "pack",
    productId: row.product.id,
    quantity: 1,
    userId: packerId,
    stationId,
    reason: "customer order",
    sourceType: "pack_task_line",
    sourceId: input.packTaskLineId,
    clientScanId: input.clientScanId,
  });

  return getPackTask(row.task.id);
}

export async function markPackException(
  packTaskId: string,
  reason: string,
  userId: string,
) {
  const db = getDb();
  const packerId = requireActor(userId);
  const task = await getPackTask(packTaskId);
  if (task.status !== "in_progress") {
    throw new Error("Pack task is not in progress");
  }

  await db
    .update(packTasks)
    .set({
      status: "exception",
      cancelReason: reason,
      updatedAt: new Date(),
    })
    .where(eq(packTasks.id, packTaskId));

  await db
    .update(orders)
    .set({ status: "on_hold", updatedAt: new Date() })
    .where(eq(orders.id, task.orderId));

  await db.insert(orderStatusHistory).values({
    orderId: task.orderId,
    status: "on_hold",
    userId: packerId,
  });

  await recordAudit({
    userId: packerId,
    action: "pack_exception",
    entityType: "pack_task",
    entityId: packTaskId,
    detail: reason,
  });

  return getPackTask(packTaskId);
}

/** PAK-7: regenerate label URL for an existing labeled parcel. */
export async function reprintLabel(packTaskId: string, userId: string) {
  const db = getDb();
  const packerId = requireActor(userId);
  const [parcel] = await db
    .select()
    .from(parcels)
    .where(eq(parcels.packTaskId, packTaskId))
    .limit(1);
  if (!parcel?.tracking) throw new Error("No parcel to reprint");

  const labelUrl = `/api/pack/label/${packTaskId}?tracking=${encodeURIComponent(parcel.tracking)}`;
  await db
    .update(parcels)
    .set({ labelUrl, updatedAt: new Date() })
    .where(eq(parcels.id, parcel.id));

  await recordAudit({
    userId: packerId,
    action: "label_reprint",
    entityType: "parcel",
    entityId: parcel.id,
    detail: parcel.tracking,
  });

  return getPackTask(packTaskId);
}

/** The packer sees what to do. The technical cause goes to the notice and the server log. */
export class CourierError extends Error {
  /** True when the carrier answered with a refusal. False when the service could not be used at all. */
  readonly refused: boolean;

  constructor(cause: unknown) {
    const refused = cause instanceof Error && cause.message === he.pack.carrierFailed;
    super(refused ? he.pack.carrierFailed : he.pack.courierUnavailable, { cause });
    this.name = "CourierError";
    this.refused = refused;
  }
}

export async function completePack(
  packTaskId: string,
  userId: string,
  options?: { simulateCarrierFailure?: boolean },
) {
  const db = getDb();
  const packerId = requireActor(userId);
  const task = await getPackTask(packTaskId);

  if (task.status !== "in_progress") {
    throw new Error("Pack task is not in progress");
  }

  const unfinished = task.lines.filter((l) => l.scannedQty < l.expectedQty);
  if (unfinished.length > 0) {
    throw new Error("Not all lines are verified");
  }

  const [existing] = await db
    .select({ id: parcels.id })
    .from(parcels)
    .where(eq(parcels.packTaskId, packTaskId))
    .limit(1);
  if (existing) throw new Error(he.pack.labelExists);
  const openParcels = await db
    .select({ id: parcels.id, status: parcels.status })
    .from(parcels)
    .where(eq(parcels.orderId, task.orderId));
  if (openParcels.some((parcel) => parcel.status === "labeled" || parcel.status === "handed_over")) {
    throw new Error("להזמנה כבר יש חבילה אחת");
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, task.orderId)).limit(1);
  const courier = !order || order.deliveryMethod === "courier";
  let tracking: string;
  let labelUrl: string;
  let carrierName: string | null;
  if (courier) {
    try {
      const label = await requestShippingLabel(packTaskId, options?.simulateCarrierFailure);
      tracking = label.tracking;
      labelUrl = label.labelUrl;
      carrierName = label.carrierName;
    } catch (error) {
      const courierError = new CourierError(error);
      if (courierError.refused) {
        // The shipping service already recorded this failure.
        const { sendNotice } = await import("@/domain/mvp");
        const { parseRecipientList } = await import("@/domain/notify");
        const { settings } = await import("@/db/schema");
        const [ops] = await db
          .select()
          .from(settings)
          .where(eq(settings.key, "ops_notice_recipients"))
          .limit(1);
        await sendNotice({
          kind: "integration_failed",
          recipients: parseRecipientList(ops?.value ?? "ofir@playsmart.local"),
          subject: "קריאה חיצונית נכשלה",
          body: courierError.message,
        });
      } else {
        const { recordDeadLetter } = await import("@/domain/mvp");
        await recordDeadLetter("courier", packTaskId, error instanceof Error ? error.message : "courier failed");
      }
      console.error("shipping label failed", error);
      throw courierError;
    }
  } else {
    tracking = `PS-STORE-${packTaskId.slice(0, 8).toUpperCase()}`;
    labelUrl = `/api/pack/slip/${packTaskId}`;
    carrierName = null;
  }

  const [parcel] = await db
    .insert(parcels)
    .values({
      orderId: task.orderId,
      packTaskId,
      carrierName,
      tracking,
      labelUrl,
      status: "labeled",
    })
    .returning();

  await db
    .update(packTasks)
    .set({
      status: "completed",
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(packTasks.id, packTaskId));

  await db
    .update(orders)
    .set({ status: "labeled", updatedAt: new Date() })
    .where(eq(orders.id, task.orderId));

  // The label exists now, so earlier courier failures for this pack need no attention.
  await db
    .update(deadLetters)
    .set({ status: "replayed" })
    .where(
      and(
        eq(deadLetters.kind, "courier"),
        eq(deadLetters.payload, packTaskId),
        eq(deadLetters.status, "open"),
      ),
    );

  await db.insert(orderStatusHistory).values({
    orderId: task.orderId,
    status: "labeled",
    userId: packerId,
  });

  await recordAudit({
    userId: packerId,
    action: "pack_complete",
    entityType: "pack_task",
    entityId: packTaskId,
    detail: tracking,
  });

  return { ...(await getPackTask(packTaskId)), parcel };
}

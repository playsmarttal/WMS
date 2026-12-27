import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  inventoryTransactions,
  orderStatusHistory,
  orders,
  packTaskLines,
  parcels,
  users,
} from "@/db/schema";
import { recordAudit } from "@/domain/audit";

async function defaultUserId() {
  const db = getDb();
  const [u] = await db
    .select()
    .from(users)
    .where(eq(users.email, "rotem@playsmart.local"))
    .limit(1);
  if (!u) throw new Error("Default user missing — run npm run db:seed");
  return u.id;
}

export async function listAwaitingHandover() {
  const db = getDb();
  return db
    .select({
      id: parcels.id,
      tracking: parcels.tracking,
      carrierName: parcels.carrierName,
      labelUrl: parcels.labelUrl,
      status: parcels.status,
      orderId: parcels.orderId,
      externalId: orders.externalId,
      recipientName: orders.recipientName,
      shipCity: orders.shipCity,
      deliveryMethod: orders.deliveryMethod,
      deliveryInstruction: orders.deliveryInstruction,
      createdAt: parcels.createdAt,
    })
    .from(parcels)
    .innerJoin(orders, eq(parcels.orderId, orders.id))
    .where(eq(parcels.status, "labeled"))
    .orderBy(parcels.createdAt);
}

export async function handoverByTracking(tracking: string, userId?: string) {
  const db = getDb();
  const uid = userId ?? (await defaultUserId());
  const code = tracking.trim();

  const [parcel] = await db
    .select()
    .from(parcels)
    .where(eq(parcels.tracking, code))
    .limit(1);
  if (!parcel) throw new Error(`Parcel not found: ${code}`);
  if (parcel.status !== "labeled") {
    throw new Error(`Parcel status is ${parcel.status}`);
  }

  await db
    .update(parcels)
    .set({
      status: "handed_over",
      handoverAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(parcels.id, parcel.id));

  await db
    .update(orders)
    .set({ status: "handed_over", updatedAt: new Date() })
    .where(eq(orders.id, parcel.orderId));

  await db.insert(orderStatusHistory).values({
    orderId: parcel.orderId,
    status: "handed_over",
    userId: uid,
  });

  // Ship deduction is already reflected by pick; record ship for traceability
  if (parcel.packTaskId) {
    const lines = await db
      .select()
      .from(packTaskLines)
      .where(eq(packTaskLines.packTaskId, parcel.packTaskId));
    for (const line of lines) {
      await db.insert(inventoryTransactions).values({
        type: "ship",
        productId: line.productId,
        quantity: line.scannedQty,
        userId: uid,
        reason: "customer order",
        sourceType: "parcel",
        sourceId: parcel.id,
        clientScanId: `ship-${parcel.id}-${line.id}`,
      });
    }
  }

  await recordAudit({
    userId: uid,
    action: "handover",
    entityType: "parcel",
    entityId: parcel.id,
    detail: code,
  });

  const { pushChannelUpdate } = await import("@/domain/mvp");
  await pushChannelUpdate(parcel.orderId);

  return { ...parcel, status: "handed_over" as const };
}

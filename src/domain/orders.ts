import { randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  channels,
  orderLines,
  orderStatusHistory,
  orders,
  products,
} from "@/db/schema";
import { allocateOrder } from "@/domain/allocate";
import { applyGifts, pushChannelUpdate } from "@/domain/mvp";
import { recordAudit } from "@/domain/audit";
import { availableQty } from "@/domain/stock";

export type NewOrderLineInput = {
  productId: string;
  quantity: number;
  type?: "purchased" | "gift";
};

export async function createSimulatedOrder(input: {
  externalId?: string;
  channelName?: string;
  type: "standard" | "same_day";
  priceTier: "consumer" | "store";
  notes?: string | null;
  couponCode?: string | null;
  discountAmount?: string | null;
  deliveryMethod?: "courier" | "store_run" | "self_pickup";
  deliveryInstruction?: string | null;
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string | null;
  shipStreet: string;
  shipHouseNumber?: string;
  shipFloor?: string;
  shipApartment?: string;
  shipCity: string;
  shipPostalCode?: string;
  lines: NewOrderLineInput[];
  userId?: string;
  /** If true, run ORD-11 allocation immediately. */
  allocate?: boolean;
}) {
  if (!input.lines.length) throw new Error("At least one line required");
  const db = getDb();

  const productIds = [...new Set(input.lines.map((line) => line.productId))];
  const foundProducts = await db
    .select()
    .from(products)
    .where(inArray(products.id, productIds));
  if (foundProducts.length !== productIds.length) {
    const found = new Set(foundProducts.map((product) => product.id));
    const missing = productIds.filter((id) => !found.has(id));
    throw new Error(`Product not found: ${missing.join(", ")}`);
  }

  const externalId =
    input.externalId?.trim() ||
    `SIM-${Date.now().toString(36)}${randomBytes(2).toString("hex")}`.toUpperCase();
  const sameId = async () => {
    const [found] = await db.select().from(orders).where(eq(orders.externalId, externalId)).limit(1);
    return found;
  };
  const existing = await sameId();
  if (existing) {
    return { order: existing, allocation: null, duplicate: true as const };
  }

  const channelName = input.channelName ?? "website";
  let [channel] = await db
    .select()
    .from(channels)
    .where(eq(channels.name, channelName))
    .limit(1);
  if (!channel) {
    [channel] = await db.insert(channels).values({ name: channelName }).returning();
  }

  const [order] = await db
    .insert(orders)
    .values({
      channelId: channel.id,
      externalId,
      type: input.type,
      status: "new",
      priceTier: input.priceTier,
      notes: input.notes ?? null,
      couponCodeSnapshot: input.couponCode ?? null,
      discountAmount: input.discountAmount ?? null,
      deliveryMethod: input.deliveryMethod ?? "courier",
      deliveryInstruction: input.deliveryInstruction ?? null,
      recipientName: input.recipientName,
      recipientPhone: input.recipientPhone,
      recipientEmail: input.recipientEmail || null,
      shipStreet: input.shipStreet,
      shipHouseNumber: input.shipHouseNumber,
      shipFloor: input.shipFloor,
      shipApartment: input.shipApartment,
      shipCity: input.shipCity,
      shipPostalCode: input.shipPostalCode ?? "0000000",
    })
    .onConflictDoNothing({ target: orders.externalId })
    .returning();
  if (!order) {
    // The same order arrived twice at once, and the other request saved it first.
    return { order: await sameId(), allocation: null, duplicate: true as const };
  }

  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    status: "new",
    userId: input.userId ?? null,
  });

  for (const line of input.lines) {
    const product = foundProducts.find((row) => row.id === line.productId);
    if (!product) throw new Error(`Product not found: ${line.productId}`);

    const unitPrice =
      line.type === "gift"
        ? "0"
        : input.priceTier === "store"
          ? (product.storePrice ?? product.consumerPrice)
          : product.consumerPrice;

    // Gift stock check at ingestion (PRM-17)
    if (line.type === "gift") {
      const avail = await availableQty(product.id);
      if (avail < line.quantity) {
        await recordAudit({
          userId: input.userId,
          action: "gift_oos_at_ingest",
          entityType: "order",
          entityId: order.id,
          detail: `${product.sku} need ${line.quantity} avail ${avail}`,
        });
      }
    }

    await db.insert(orderLines).values({
      orderId: order.id,
      productId: product.id,
      quantity: line.quantity,
      type: line.type ?? "purchased",
      unitPrice,
    });
  }

  await recordAudit({
    userId: input.userId,
    action: "order_created",
    entityType: "order",
    entityId: order.id,
    detail: externalId,
  });

  await applyGifts(order.id, input.userId);

  if (input.allocate !== false) {
    const result = await allocateOrder(order.id, input.userId);
    await pushChannelUpdate(order.id);
    return { order, allocation: result };
  }

  await pushChannelUpdate(order.id);
  return { order, allocation: null };
}

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  appliedPromotions,
  channels,
  countTasks,
  coupons,
  deadLetters,
  influencers,
  inventoryTransactions,
  locations,
  orderChangeRequests,
  orderLines,
  orderStatusHistory,
  orders,
  outboundMessages,
  parcels,
  policies,
  products,
  promotions,
  purchaseOrderLines,
  purchaseOrders,
  receiptLines,
  receipts,
  returnLines,
  returns,
  roles,
  settings,
  suppliers,
  userRoles,
  users,
} from "@/db/schema";
import { allocateOrder } from "@/domain/allocate";
import { recordAudit } from "@/domain/audit";
import {
  enabledNotifyChannels,
  invalidRecipients,
  parseRecipientList,
  RECIPIENT_SETTINGS,
  type NotifyChannel,
} from "@/domain/notify";
import { drainChannels, drainNotify, notifyChannelStatus, replayNotify } from "@/lib/service-clients";
import {
  parseCatalogOrder,
  POLICIES_ORDER_KEY,
  presentCatalogRow,
  SETTING_CATALOG,
  SETTINGS_ORDER_KEY,
  sortCatalogRows,
} from "@/domain/settings-catalog";
import { listStockOnHand } from "@/domain/stock";
import { he } from "@/i18n/he";

const PICKING_STARTED = new Set([
  "in_picking",
  "waiting_for_packing",
  "in_packing",
  "labeled",
  "on_hold",
]);
const HANDED = new Set(["handed_over", "handed_to_carrier"]);

export async function ensureMvpDefaults() {
  const db = getDb();
  const policyDefaults = [
    ["gift_oos_policy", "ship_without"],
    ["reservation", "all_or_nothing"],
    ["parcels_per_order", "one"],
  ] as const;
  for (const [key, value] of policyDefaults) {
    const [row] = await db.select().from(policies).where(eq(policies.key, key)).limit(1);
    if (!row) await db.insert(policies).values({ key, value });
  }
  const settingDefaults = [
    ["email_sender", "warehouse@playsmart.local"],
    ["theme", "system"],
    ["notify_email", "1"],
    ["notify_telegram", "1"],
    ["notify_whatsapp", "0"],
    ["pick_quantity_mode", "scan"],
    ["gift_notice_recipients", "tal@playsmart.local, ofir@playsmart.local, shelly@playsmart.local"],
    ["ops_notice_recipients", "ofir@playsmart.local"],
    ["telegram_chat_ids", ""],
    ["whatsapp_recipients", "0500000010, 0500000003, 0500000011"],
  ] as const;
  for (const [key, value] of settingDefaults) {
    const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
    if (!row) await db.insert(settings).values({ key, value });
  }
  const extraPolicies = [
    ["gift_after_cancel", "remove"],
    ["allocation_priority", "same_day_then_earliest"],
    ["short_pick", "hold"],
  ] as const;
  for (const [key, value] of extraPolicies) {
    const [row] = await db.select().from(policies).where(eq(policies.key, key)).limit(1);
    if (!row) await db.insert(policies).values({ key, value });
  }
}

async function setting(key: string, fallback: string) {
  const db = getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return row?.value ?? fallback;
}

async function policy(key: string, fallback: string) {
  const db = getDb();
  const [row] = await db.select().from(policies).where(eq(policies.key, key)).limit(1);
  return row?.value ?? fallback;
}

async function recordOutbound(input: {
  kind: string;
  channel: string;
  sender: string;
  recipients: string[];
  subject: string;
  body: string;
  status: string;
  attempts?: number;
  error?: string | null;
}) {
  const db = getDb();
  const [row] = await db
    .insert(outboundMessages)
    .values({
      kind: input.kind,
      channel: input.channel,
      sender: input.sender,
      recipients: input.recipients.join(", "),
      subject: input.subject,
      body: input.body,
      status: input.status,
      attempts: input.attempts ?? 1,
      error: input.error ?? null,
    })
    .returning();
  return row;
}

async function writeDeadLetter(kind: string, payload: string, error: string) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(deadLetters)
    .where(and(eq(deadLetters.kind, kind), eq(deadLetters.payload, payload), eq(deadLetters.status, "open")))
    .limit(1);
  if (existing) {
    const [row] = await db
      .update(deadLetters)
      .set({ error, attempts: existing.attempts + 1 })
      .where(eq(deadLetters.id, existing.id))
      .returning();
    return row;
  }
  const [row] = await db.insert(deadLetters).values({ kind, payload, error, attempts: 3 }).returning();
  return row;
}

async function phonesForEmails(emails: string[]) {
  const wanted = new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean));
  if (wanted.size === 0) return [];
  const db = getDb();
  const rows = await db.select({ email: users.email, phone: users.phone }).from(users);
  return rows
    .filter((row) => wanted.has(row.email.toLowerCase()) && row.phone)
    .map((row) => row.phone as string);
}

async function recipientsForChannel(channel: NotifyChannel, emailRecipients: string[]) {
  if (channel === "email") return emailRecipients;
  if (channel === "telegram") return parseRecipientList(await setting("telegram_chat_ids", ""));
  const configured = parseRecipientList(await setting("whatsapp_recipients", ""));
  if (configured.length > 0) return configured;
  return phonesForEmails(emailRecipients);
}

export async function listNotifyChannels() {
  await ensureMvpDefaults();
  const settingsMap = {
    notify_email: await setting("notify_email", "1"),
    notify_telegram: await setting("notify_telegram", "1"),
    notify_whatsapp: await setting("notify_whatsapp", "1"),
    telegram_chat_ids: await setting("telegram_chat_ids", ""),
    whatsapp_recipients: await setting("whatsapp_recipients", ""),
    gift_notice_recipients: await setting(
      "gift_notice_recipients",
      "tal@playsmart.local, ofir@playsmart.local, shelly@playsmart.local",
    ),
  };
  const opsRecipients = await setting("ops_notice_recipients", "ofir@playsmart.local");
  const enabled = new Set(enabledNotifyChannels(settingsMap));
  const remote = await notifyChannelStatus();
  const modes = new Map(remote.channels.map((row) => [row.channel, row.mode]));
  return (["email", "telegram", "whatsapp"] as const).map((channel) => ({
    channel,
    enabled: enabled.has(channel),
    mode: modes.get(channel) ?? "simulated",
    recipients:
      channel === "email"
        ? settingsMap.gift_notice_recipients
        : channel === "telegram"
          ? settingsMap.telegram_chat_ids
          : settingsMap.whatsapp_recipients,
    // Email has a second list, for failed integrations.
    failureRecipients: channel === "email" ? opsRecipients : null,
  }));
}

export type PickQuantityMode = "scan" | "manual";

export async function pickQuantityMode(): Promise<PickQuantityMode> {
  return (await setting("pick_quantity_mode", "scan")) === "manual" ? "manual" : "scan";
}

export async function sendNotice(input: {
  kind: string;
  recipients: string[];
  subject: string;
  body: string;
  channels?: NotifyChannel[];
  /** Replaces the saved recipients of a channel for this notice only. */
  recipientsByChannel?: Partial<Record<NotifyChannel, string[]>>;
}) {
  await ensureMvpDefaults();
  const sender = await setting("email_sender", "warehouse@playsmart.local");
  if (input.kind === "channel_update") {
    const row = await recordOutbound({
      kind: input.kind,
      channel: "channel",
      sender,
      recipients: input.recipients,
      subject: input.subject,
      body: input.body,
      status: "queued",
      attempts: 0,
    });
    void drainChannels().catch(() => undefined);
    return row;
  }

  const settingsMap = {
    notify_email: await setting("notify_email", "1"),
    notify_telegram: await setting("notify_telegram", "1"),
    notify_whatsapp: await setting("notify_whatsapp", "1"),
  };
  const channels = input.channels ?? enabledNotifyChannels(settingsMap);
  const rows = [];
  for (const channel of channels) {
    const recipients =
      input.recipientsByChannel?.[channel] ?? (await recipientsForChannel(channel, input.recipients));
    if (recipients.length === 0) {
      rows.push(
        await recordOutbound({
          kind: input.kind,
          channel,
          sender,
          recipients: [],
          subject: input.subject,
          body: input.body,
          status: "skipped",
          error: "לא הוגדרו נמענים לערוץ",
        }),
      );
      continue;
    }
    rows.push(
      await recordOutbound({
        kind: input.kind,
        channel,
        sender,
        recipients,
        subject: input.subject,
        body: input.body,
        status: "queued",
        attempts: 0,
      }),
    );
  }
  const fail =
    process.env.ALLOW_TEST_OVERRIDES === "1" ? process.env.NOTIFY_FAIL : undefined;
  if (process.env.ALLOW_TEST_OVERRIDES === "1") {
    await drainNotify(fail).catch(() => undefined);
  } else {
    void drainNotify().catch(() => undefined);
  }
  return rows[0] ?? null;
}

export type TestNoticeTargets = Partial<Record<NotifyChannel, string>>;

/** With targets, sends only to those channels and recipients. The saved defaults do not change. */
export async function sendTestNotice(actorId: string, targets?: TestNoticeTargets) {
  const chosen = targets
    ? (Object.entries(targets) as Array<[NotifyChannel, string]>).map(
        ([channel, value]) => [channel, parseRecipientList(value)] as const,
      )
    : null;
  if (chosen) {
    if (chosen.length === 0) throw new Error(he.mvp.testNoticeNoChannel);
    for (const [channel, list] of chosen) {
      if (list.length === 0) throw new Error(he.mvp.testNoticeNoRecipient);
      if (list.length > 10) throw new Error(he.mvp.testNoticeTooMany);
      const wrong = invalidRecipients(channel, list);
      if (wrong.length > 0) throw new Error(he.mvp.testNoticeBadRecipient.replace("{value}", wrong[0]));
    }
  }
  const recipients = parseRecipientList(
    await setting(
      "gift_notice_recipients",
      "tal@playsmart.local, ofir@playsmart.local, shelly@playsmart.local",
    ),
  );
  const row = await sendNotice({
    kind: "test_notice",
    recipients,
    subject: "התראת בדיקה",
    body: "בדיקת ערוצי ההתראה של המחסן.",
    channels: chosen?.map(([channel]) => channel),
    recipientsByChannel: chosen ? Object.fromEntries(chosen) : undefined,
  });
  await recordAudit({
    userId: actorId,
    action: "test_notice_sent",
    entityType: "outbound_message",
    entityId: row?.id,
    detail: (chosen ? chosen.flatMap(([, list]) => list) : recipients).join(", "),
  });
  return row;
}

export async function listUsers() {
  const db = getDb();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      phone: users.phone,
      active: users.active,
      role: roles.name,
    })
    .from(users)
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(roles.id, userRoles.roleId));
  const byId = new Map<string, {
    id: string;
    name: string;
    username: string | null;
    email: string;
    phone: string | null;
    active: boolean;
    roles: string[];
  }>();
  for (const row of rows) {
    const current = byId.get(row.id) ?? {
      id: row.id,
      name: row.name,
      username: row.username,
      email: row.email,
      phone: row.phone,
      active: row.active,
      roles: [],
    };
    if (row.role && !current.roles.includes(row.role)) current.roles.push(row.role);
    byId.set(row.id, current);
  }
  return [...byId.values()];
}

async function roleId(name: string) {
  const db = getDb();
  const [existing] = await db.select().from(roles).where(eq(roles.name, name)).limit(1);
  if (existing) return existing.id;
  const [created] = await db.insert(roles).values({ name, permissions: [name] }).returning();
  return created.id;
}

export async function saveUser(input: {
  id?: string;
  name: string;
  username?: string;
  email: string;
  phone?: string;
  role: string;
  active?: boolean;
  actorId: string;
}) {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@")) throw new Error("אימייל לא תקין");
  const username = (input.username?.trim() || email.split("@")[0]).toLowerCase();
  const [emailOwner] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (emailOwner && emailOwner.id !== input.id) throw new Error("האימייל כבר קיים");
  const [usernameOwner] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (usernameOwner && usernameOwner.id !== input.id) throw new Error("שם המשתמש כבר קיים");
  let userId = input.id;
  if (userId) {
    await db
      .update(users)
      .set({
        name: input.name.trim(),
        username,
        email,
        phone: input.phone?.trim() || null,
        active: input.active ?? true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
    await db.delete(userRoles).where(eq(userRoles.userId, userId));
  } else {
    const [created] = await db
      .insert(users)
      .values({
        name: input.name.trim(),
        username,
        email,
        phone: input.phone?.trim() || null,
        active: input.active ?? true,
      })
      .returning();
    userId = created.id;
  }
  await db.insert(userRoles).values({ userId, roleId: await roleId(input.role) });
  await recordAudit({
    userId: input.actorId,
    action: input.id ? "user_updated" : "user_created",
    entityType: "user",
    entityId: userId,
    detail: email,
  });
  return (await listUsers()).find((row) => row.id === userId);
}

export async function setUserActive(id: string, active: boolean, actorId: string) {
  const db = getDb();
  await db.update(users).set({ active, updatedAt: new Date() }).where(eq(users.id, id));
  await recordAudit({
    userId: actorId,
    action: active ? "user_activated" : "user_deactivated",
    entityType: "user",
    entityId: id,
  });
}

export async function listProducts() {
  const stock = await listStockOnHand();
  const age = new Map(stock.map((row) => [row.productId, row]));
  const db = getDb();
  const rows = await db.select().from(products).orderBy(products.sku);
  return rows.map((row) => ({
    ...row,
    onHand: age.get(row.id)?.onHand ?? 0,
    stockAgeDays: age.get(row.id)?.stockAgeDays ?? null,
  }));
}

export async function saveProduct(input: {
  id?: string;
  sku: string;
  barcode: string;
  description: string;
  sizeClass: "small" | "medium" | "large";
  consumerPrice: string;
  storePrice?: string;
  recommendedAge?: string;
  supplierName?: string;
  lengthCm?: string;
  widthCm?: string;
  heightCm?: string;
  actorId: string;
}) {
  const db = getDb();
  const values = {
    sku: input.sku.trim(),
    barcode: input.barcode.trim(),
    description: input.description.trim(),
    sizeClass: (input.sizeClass === "medium" || input.sizeClass === "large" ? input.sizeClass : "small") as
      "small" | "medium" | "large",
    consumerPrice: input.consumerPrice,
    storePrice: input.storePrice || null,
    recommendedAge: input.recommendedAge || null,
    supplierName: input.supplierName || null,
    lengthCm: input.lengthCm || null,
    widthCm: input.widthCm || null,
    heightCm: input.heightCm || null,
    updatedAt: new Date(),
  };
  if (input.id) {
    await db.update(products).set(values).where(eq(products.id, input.id));
  } else {
    await db.insert(products).values(values);
  }
  await recordAudit({
    userId: input.actorId,
    action: input.id ? "product_updated" : "product_created",
    entityType: "product",
    detail: values.sku,
  });
  return listProducts();
}

export async function importProducts(csv: string, actorId: string) {
  const lines = csv.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const start = lines[0]?.toLowerCase().includes("sku") ? 1 : 0;
  let count = 0;
  for (const line of lines.slice(start)) {
    const [sku, barcode, description, consumerPrice, storePrice, sizeClass] = line.split(",").map((part) => part.trim());
    if (!sku || !barcode || !description || !consumerPrice) continue;
    const size = sizeClass === "medium" || sizeClass === "large" ? sizeClass : "small";
    const db = getDb();
    const [existing] = await db.select().from(products).where(eq(products.sku, sku)).limit(1);
    await saveProduct({
      id: existing?.id,
      sku,
      barcode,
      description,
      consumerPrice,
      storePrice,
      sizeClass: size,
      actorId,
    });
    count += 1;
  }
  return { imported: count };
}

export async function listLocations() {
  const db = getDb();
  return db.select().from(locations).orderBy(locations.row, locations.column, locations.bin);
}

export async function saveLocation(input: {
  row: string;
  column: string;
  bin: string;
  locationType?: "pick" | "bulk" | "returns" | "quarantine";
  actorId: string;
}) {
  const db = getDb();
  const [row] = await db
    .insert(locations)
    .values({
      row: input.row.trim(),
      column: input.column.trim(),
      bin: input.bin.trim(),
      locationType: input.locationType ?? "pick",
    })
    .returning();
  await recordAudit({
    userId: input.actorId,
    action: "location_created",
    entityType: "location",
    entityId: row.id,
    detail: `${row.row}-${row.column}-${row.bin}`,
  });
  return row;
}

export async function moveStock(input: {
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  actorId: string;
}) {
  if (input.quantity <= 0) throw new Error("כמות חייבת להיות חיובית");
  const db = getDb();
  await db.insert(inventoryTransactions).values({
    type: "move",
    productId: input.productId,
    fromLocationId: input.fromLocationId,
    toLocationId: input.toLocationId,
    quantity: input.quantity,
    userId: input.actorId,
    reason: "location move",
  });
  await recordAudit({
    userId: input.actorId,
    action: "stock_moved",
    entityType: "product",
    entityId: input.productId,
    detail: String(input.quantity),
  });
}

async function allocateAwaiting(actorId: string) {
  const db = getDb();
  const waiting = await db.select().from(orders).where(eq(orders.status, "awaiting_stock"));
  waiting.sort((a, b) => {
    if (a.type !== b.type) return a.type === "same_day" ? -1 : 1;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });
  for (const order of waiting) {
    await allocateOrder(order.id, actorId);
  }
}

export async function createPurchaseOrder(input: {
  supplierName: string;
  productId: string;
  quantity: number;
  unitCost?: string;
  actorId: string;
}) {
  const db = getDb();
  let [supplier] = await db.select().from(suppliers).where(eq(suppliers.name, input.supplierName.trim())).limit(1);
  if (!supplier) {
    [supplier] = await db.insert(suppliers).values({ name: input.supplierName.trim() }).returning();
  }
  const [po] = await db
    .insert(purchaseOrders)
    .values({ supplierId: supplier.id, status: "sent", createdBy: input.actorId })
    .returning();
  await db.insert(purchaseOrderLines).values({
    purchaseOrderId: po.id,
    productId: input.productId,
    quantity: input.quantity,
    unitCost: input.unitCost || null,
  });
  await recordAudit({
    userId: input.actorId,
    action: "purchase_order_created",
    entityType: "purchase_order",
    entityId: po.id,
  });
  return po;
}

export function locationCode(row: { row: string; column: string; bin: string }) {
  return `${row.row}-${row.column}-${row.bin}`;
}

export async function suggestPutaway(productId: string) {
  const db = getDb();
  const stocked = await db
    .select({
      locationId: inventoryTransactions.toLocationId,
    })
    .from(inventoryTransactions)
    .where(eq(inventoryTransactions.productId, productId))
    .orderBy(desc(inventoryTransactions.createdAt))
    .limit(1);
  if (stocked[0]?.locationId) {
    const [location] = await db.select().from(locations).where(eq(locations.id, stocked[0].locationId)).limit(1);
    if (location) return { id: location.id, code: locationCode(location) };
  }
  const [fallback] = await db.select().from(locations).where(eq(locations.locationType, "pick")).limit(1);
  return fallback ? { id: fallback.id, code: locationCode(fallback) } : null;
}

async function resolveLocation(locationId?: string, locationBarcode?: string) {
  const db = getDb();
  if (locationBarcode?.trim()) {
    const code = locationBarcode.trim().toUpperCase();
    const rows = await db.select().from(locations);
    const match = rows.find((row) => locationCode(row).toUpperCase() === code);
    if (!match) throw new Error("סריקת המיקום לא תואמת מיקום במחסן");
    if (locationId && locationId !== match.id) throw new Error("סריקת המיקום לא תואמת את המיקום שנבחר");
    return match;
  }
  if (!locationId) throw new Error("קבלה דורשת סריקת מיקום");
  const [location] = await db.select().from(locations).where(eq(locations.id, locationId)).limit(1);
  if (!location) throw new Error("המיקום לא נמצא");
  return location;
}

export async function listPurchaseOrders() {
  const db = getDb();
  const rows = await db
    .select({
      id: purchaseOrders.id,
      status: purchaseOrders.status,
      supplier: suppliers.name,
      productId: purchaseOrderLines.productId,
      sku: products.sku,
      quantity: purchaseOrderLines.quantity,
      unitCost: purchaseOrderLines.unitCost,
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .innerJoin(purchaseOrderLines, eq(purchaseOrderLines.purchaseOrderId, purchaseOrders.id))
    .innerJoin(products, eq(products.id, purchaseOrderLines.productId))
    .orderBy(desc(purchaseOrders.createdAt));
  const withSuggestion = [];
  for (const row of rows) {
    withSuggestion.push({ ...row, suggestedLocation: await suggestPutaway(row.productId) });
  }
  return withSuggestion;
}

export async function receivePurchaseOrder(input: {
  purchaseOrderId: string;
  receivedQty: number;
  damagedQty: number;
  locationId?: string;
  locationBarcode?: string;
  actorId: string;
}) {
  const db = getDb();
  const location = await resolveLocation(input.locationId, input.locationBarcode);
  const [line] = await db
    .select()
    .from(purchaseOrderLines)
    .where(eq(purchaseOrderLines.purchaseOrderId, input.purchaseOrderId))
    .limit(1);
  if (!line) throw new Error("שורת רכש לא נמצאה");
  if (input.damagedQty < 0 || input.receivedQty < input.damagedQty) {
    throw new Error("כמות פגומה לא יכולה לעבור את הכמות שהתקבלה");
  }
  const sellable = input.receivedQty - input.damagedQty;
  const [receipt] = await db
    .insert(receipts)
    .values({
      purchaseOrderId: input.purchaseOrderId,
      status: "posted",
      receivedBy: input.actorId,
      receivedAt: new Date(),
    })
    .returning();
  await db.insert(receiptLines).values({
    receiptId: receipt.id,
    productId: line.productId,
    expectedQty: line.quantity,
    receivedQty: input.receivedQty,
    damagedQty: input.damagedQty,
    locationId: location.id,
  });
  if (sellable > 0) {
    await db.insert(inventoryTransactions).values({
      type: "receipt",
      productId: line.productId,
      toLocationId: location.id,
      quantity: sellable,
      userId: input.actorId,
      reason: "purchase receipt",
      sourceType: "receipt",
      sourceId: receipt.id,
    });
    await db
      .update(products)
      .set({ firstReceivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(products.id, line.productId), sql`${products.firstReceivedAt} is null`));
  }
  if (input.damagedQty > 0) {
    await db.insert(inventoryTransactions).values({
      type: "adjustment",
      productId: line.productId,
      toLocationId: location.id,
      quantity: 0,
      userId: input.actorId,
      reason: `damaged ${input.damagedQty}`,
      sourceType: "receipt",
      sourceId: receipt.id,
    });
  }
  const status = input.receivedQty >= line.quantity ? "received" : "partly_received";
  await db.update(purchaseOrders).set({ status, updatedAt: new Date() }).where(eq(purchaseOrders.id, input.purchaseOrderId));
  await allocateAwaiting(input.actorId);
  await recordAudit({
    userId: input.actorId,
    action: "receipt_posted",
    entityType: "receipt",
    entityId: receipt.id,
    detail: `sellable ${sellable}`,
  });
  return { receipt, sellable };
}

export async function listOrders() {
  const db = getDb();
  const rows = await db
    .select({
      id: orders.id,
      externalId: orders.externalId,
      status: orders.status,
      type: orders.type,
      priceTier: orders.priceTier,
      notes: orders.notes,
      recipientName: orders.recipientName,
      shipCity: orders.shipCity,
      deliveryMethod: orders.deliveryMethod,
      deliveryInstruction: orders.deliveryInstruction,
      couponCodeSnapshot: orders.couponCodeSnapshot,
      channelName: channels.name,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(channels, eq(channels.id, orders.channelId))
    .orderBy(desc(orders.createdAt));
  const ids = rows.map((row) => row.id);
  const lines = ids.length
    ? await db
        .select({
          orderId: orderLines.orderId,
          quantity: orderLines.quantity,
        })
        .from(orderLines)
        .where(inArray(orderLines.orderId, ids))
    : [];
  const units = new Map<string, number>();
  for (const line of lines) {
    units.set(line.orderId, (units.get(line.orderId) ?? 0) + line.quantity);
  }
  return rows.map((row) => ({
    ...row,
    unitCount: units.get(row.id) ?? 0,
  }));
}

export async function getOrderDetail(orderId: string) {
  const db = getDb();
  const [order] = await db
    .select({
      id: orders.id,
      externalId: orders.externalId,
      status: orders.status,
      type: orders.type,
      recipientName: orders.recipientName,
      recipientPhone: orders.recipientPhone,
      shipStreet: orders.shipStreet,
      shipHouseNumber: orders.shipHouseNumber,
      shipCity: orders.shipCity,
      notes: orders.notes,
      deliveryMethod: orders.deliveryMethod,
      deliveryInstruction: orders.deliveryInstruction,
      couponCodeSnapshot: orders.couponCodeSnapshot,
      channelName: channels.name,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(channels, eq(channels.id, orders.channelId))
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) throw new Error(he.ops.holdMissing);
  const lines = await db
    .select({
      id: orderLines.id,
      sku: products.sku,
      description: products.description,
      quantity: orderLines.quantity,
      type: orderLines.type,
    })
    .from(orderLines)
    .innerJoin(products, eq(products.id, orderLines.productId))
    .where(eq(orderLines.orderId, orderId));
  const history = await db
    .select({
      status: orderStatusHistory.status,
      createdAt: orderStatusHistory.createdAt,
    })
    .from(orderStatusHistory)
    .where(eq(orderStatusHistory.orderId, orderId))
    .orderBy(orderStatusHistory.createdAt);
  return { ...order, lines, history };
}

export async function requestOrderChange(input: {
  orderId: string;
  kind: "cancel" | "edit";
  detail?: string;
  actorId: string;
}) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!order) throw new Error("ההזמנה לא נמצאה");
  if (HANDED.has(order.status)) throw new Error("אחרי מסירה משתמשים בתהליך ההחזרות");
    if (!PICKING_STARTED.has(order.status) && order.status !== "cancelled") {
    if (input.kind === "cancel") {
      await db.update(orders).set({ status: "cancelled", updatedAt: new Date() }).where(eq(orders.id, order.id));
      await db.insert(orderStatusHistory).values({ orderId: order.id, status: "cancelled", userId: input.actorId });
    } else if (input.detail?.trim()) {
      await db.update(orders).set({ notes: input.detail.trim(), updatedAt: new Date() }).where(eq(orders.id, order.id));
    }
    await recordAudit({
      userId: input.actorId,
      action: input.kind === "cancel" ? "order_cancelled" : "order_edited",
      entityType: "order",
      entityId: order.id,
      detail: input.detail,
    });
    return { status: "applied" as const };
  }
  const [request] = await db
    .insert(orderChangeRequests)
    .values({
      orderId: order.id,
      kind: input.kind,
      detail: input.detail,
      requestedBy: input.actorId,
    })
    .returning();
  return { status: "needs_approval" as const, request };
}

export async function decideOrderChange(input: { requestId: string; approve: boolean; actorId: string }) {
  const db = getDb();
  const [request] = await db.select().from(orderChangeRequests).where(eq(orderChangeRequests.id, input.requestId)).limit(1);
  if (!request || request.status !== "pending") throw new Error("הבקשה לא ממתינה");
  await db
    .update(orderChangeRequests)
    .set({ status: input.approve ? "approved" : "rejected", decidedBy: input.actorId })
    .where(eq(orderChangeRequests.id, request.id));
  if (input.approve && request.kind === "cancel") {
    await db.update(orders).set({ status: "cancelled", updatedAt: new Date() }).where(eq(orders.id, request.orderId));
    await db.insert(orderStatusHistory).values({
      orderId: request.orderId,
      status: "cancelled",
      userId: input.actorId,
    });
  }
  if (input.approve && request.kind === "edit" && request.detail?.trim()) {
    await db.update(orders).set({ notes: request.detail.trim(), updatedAt: new Date() }).where(eq(orders.id, request.orderId));
  }
  await recordAudit({
    userId: input.actorId,
    action: input.approve ? "order_change_approved" : "order_change_rejected",
    entityType: "order",
    entityId: request.orderId,
  });
}

export async function listChangeRequests() {
  const db = getDb();
  return db.select().from(orderChangeRequests).orderBy(desc(orderChangeRequests.createdAt));
}

export async function unpackOrder(orderId: string, actorId: string) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) throw new Error("ההזמנה לא נמצאה");
  if (HANDED.has(order.status)) throw new Error("אי אפשר לפרוק הזמנה שכבר נמסרה");
  if (order.status !== "labeled") throw new Error("אפשר לפרוק רק הזמנה מסומנת");
  await db.update(parcels).set({ status: "failed", updatedAt: new Date() }).where(eq(parcels.orderId, orderId));
  await db.update(orders).set({ status: "waiting_for_packing", updatedAt: new Date() }).where(eq(orders.id, orderId));
  await recordAudit({
    userId: actorId,
    action: "order_unpacked",
    entityType: "order",
    entityId: orderId,
  });
}

export async function createReturn(input: {
  orderId: string;
  productId: string;
  quantity: number;
  disposition: "restock" | "write_off" | "return_to_supplier";
  locationId?: string;
  supplierReturn?: boolean;
  actorId: string;
}) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!order || !HANDED.has(order.status)) throw new Error("החזרה אפשרית רק אחרי מסירה");
  const [ret] = await db
    .insert(returns)
    .values({
      orderId: input.orderId,
      status: "closed",
      reason: input.supplierReturn ? "supplier" : "customer",
      supplierReturn: Boolean(input.supplierReturn),
    })
    .returning();
  await db.insert(returnLines).values({
    returnId: ret.id,
    productId: input.productId,
    quantity: input.quantity,
    disposition: input.disposition,
    locationId: input.locationId,
  });
  if (input.disposition === "restock") {
    if (!input.locationId) throw new Error("החזרה למלאי דורשת מיקום");
    await db.insert(inventoryTransactions).values({
      type: "return",
      productId: input.productId,
      toLocationId: input.locationId,
      quantity: input.quantity,
      userId: input.actorId,
      reason: "customer return",
      sourceType: "return",
      sourceId: ret.id,
    });
  }
  await recordAudit({
    userId: input.actorId,
    action: "return_closed",
    entityType: "return",
    entityId: ret.id,
  });
  return ret;
}

export async function listReturns() {
  const db = getDb();
  return db.select().from(returns).orderBy(desc(returns.createdAt));
}

export async function createCount(input: {
  locationId?: string;
  productId?: string;
  basketBarcode: string;
  actorId: string;
}) {
  if (!input.basketBarcode.trim()) throw new Error("צריך לסרוק סלסלה");
  const stock = await listStockOnHand();
  let expected = input.productId
    ? Number(stock.find((row) => row.productId === input.productId)?.onHand ?? 0)
    : 0;
  if (input.productId && input.locationId) {
    const dbForCount = getDb();
    const txns = await dbForCount
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.productId, input.productId));
    expected = txns.reduce((sum, txn) => {
      if (txn.toLocationId === input.locationId) sum += txn.quantity;
      if (txn.fromLocationId === input.locationId) sum -= txn.quantity;
      return sum;
    }, 0);
  }
  const db = getDb();
  const [task] = await db
    .insert(countTasks)
    .values({
      locationId: input.locationId,
      productId: input.productId,
      basketBarcode: input.basketBarcode.trim(),
      expectedQty: expected,
      createdBy: input.actorId,
    })
    .returning();
  return task;
}

export async function submitCount(input: { taskId: string; countedQty: number; actorId: string }) {
  const db = getDb();
  await db
    .update(countTasks)
    .set({ countedQty: input.countedQty, status: "counted" })
    .where(eq(countTasks.id, input.taskId));
  await recordAudit({
    userId: input.actorId,
    action: "count_submitted",
    entityType: "count_task",
    entityId: input.taskId,
  });
}

export async function decideCount(input: { taskId: string; approve: boolean; actorId: string }) {
  const db = getDb();
  const [task] = await db.select().from(countTasks).where(eq(countTasks.id, input.taskId)).limit(1);
  if (!task || task.countedQty == null) throw new Error("הספירה עוד לא הוגשה");
  await db
    .update(countTasks)
    .set({ status: input.approve ? "approved" : "rejected" })
    .where(eq(countTasks.id, task.id));
  if (input.approve && task.productId && task.countedQty !== task.expectedQty) {
    const delta = task.countedQty - task.expectedQty;
    await db.insert(inventoryTransactions).values({
      type: "adjustment",
      productId: task.productId,
      toLocationId: delta > 0 ? task.locationId : null,
      fromLocationId: delta < 0 ? task.locationId : null,
      quantity: Math.abs(delta),
      userId: input.actorId,
      reason: "count variance",
      sourceType: "count_task",
      sourceId: task.id,
    });
  }
}

export async function listCounts() {
  const db = getDb();
  return db.select().from(countTasks).orderBy(desc(countTasks.createdAt));
}

export async function adjustStock(input: {
  productId: string;
  locationId: string;
  quantity: number;
  reason: string;
  actorId: string;
}) {
  if (!input.reason.trim()) throw new Error("תיקון מלאי דורש סיבה");
  const db = getDb();
  const [txn] = await db
    .insert(inventoryTransactions)
    .values({
      type: "adjustment",
      productId: input.productId,
      toLocationId: input.quantity > 0 ? input.locationId : null,
      fromLocationId: input.quantity < 0 ? input.locationId : null,
      quantity: Math.abs(input.quantity),
      userId: input.actorId,
      reason: input.reason.trim(),
    })
    .returning();
  await recordAudit({
    userId: input.actorId,
    action: "stock_adjusted",
    entityType: "inventory_transaction",
    entityId: txn.id,
    detail: input.reason.trim(),
  });
}

export async function itemHistory(productId: string) {
  const db = getDb();
  const ledger = await db
    .select()
    .from(inventoryTransactions)
    .where(eq(inventoryTransactions.productId, productId))
    .orderBy(inventoryTransactions.createdAt);
  const fulfilled = await db
    .select({
      orderId: orders.id,
      externalId: orders.externalId,
      status: orders.status,
      quantity: orderLines.quantity,
      createdAt: orders.createdAt,
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(eq(orderLines.productId, productId));
  return [
    ...ledger.map((row) => ({
      kind: "ledger",
      type: row.type,
      quantity: row.quantity,
      fromLocationId: row.fromLocationId,
      toLocationId: row.toLocationId,
      reason: row.reason,
      createdAt: row.createdAt,
    })),
    ...fulfilled.map((row) => ({
      kind: "order",
      type: row.status,
      quantity: row.quantity,
      externalId: row.externalId,
      createdAt: row.createdAt,
    })),
  ];
}

export async function listPolicies() {
  await ensureMvpDefaults();
  const db = getDb();
  const rows = await db.select().from(policies);
  const order = parseCatalogOrder(await setting(POLICIES_ORDER_KEY, ""), "policies");
  return sortCatalogRows(
    rows.map((row) => presentCatalogRow("policies", row)),
    order,
  );
}

export async function savePolicy(key: string, value: string, actorId: string) {
  const db = getDb();
  const [existing] = await db.select().from(policies).where(eq(policies.key, key)).limit(1);
  if (existing) {
    await db.update(policies).set({ value, updatedBy: actorId, updatedAt: new Date() }).where(eq(policies.key, key));
  } else {
    await db.insert(policies).values({ key, value, updatedBy: actorId });
  }
}

export async function listSettings() {
  await ensureMvpDefaults();
  const db = getDb();
  const rows = await db.select().from(settings);
  const order = parseCatalogOrder(await setting(SETTINGS_ORDER_KEY, ""), "settings");
  return sortCatalogRows(
    rows
      .filter((row) => row.key !== "session_signing_secret" && SETTING_CATALOG.some((entry) => entry.key === row.key))
      .map((row) => presentCatalogRow("settings", row)),
    order,
  );
}

export async function saveSetting(key: string, value: string, actorId: string) {
  if (key === "session_signing_secret") throw new Error("Cannot change the session secret");
  const channel = RECIPIENT_SETTINGS[key];
  if (channel) {
    const wrong = invalidRecipients(channel, parseRecipientList(value));
    if (wrong.length > 0) throw new Error(he.mvp.testNoticeBadRecipient.replace("{value}", wrong[0]));
  }
  const db = getDb();
  const [existing] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  if (existing) {
    await db.update(settings).set({ value, updatedBy: actorId, updatedAt: new Date() }).where(eq(settings.key, key));
  } else {
    await db.insert(settings).values({ key, value, updatedBy: actorId });
  }
}

export async function saveInfluencer(name: string, commissionValue: string) {
  const db = getDb();
  const [row] = await db.insert(influencers).values({ name, commissionValue }).returning();
  return row;
}

export async function saveCoupon(code: string, influencerId: string | null, discountValue: string) {
  const db = getDb();
  const [row] = await db
    .insert(coupons)
    .values({ code: code.trim().toUpperCase(), influencerId, discountValue })
    .returning();
  return row;
}

export async function savePromotion(input: {
  name: string;
  giftProductId: string;
  giftQuantity: number;
  couponCode?: string;
  minimumSpend?: string;
}) {
  const db = getDb();
  const [row] = await db.insert(promotions).values({
    name: input.name,
    giftProductId: input.giftProductId,
    giftQuantity: input.giftQuantity,
    couponCode: input.couponCode?.trim().toUpperCase() || null,
    minimumSpend: input.minimumSpend || null,
  }).returning();
  return row;
}

export async function listPromotions() {
  const db = getDb();
  return {
    promotions: await db.select().from(promotions),
    coupons: await db.select().from(coupons),
    influencers: await db.select().from(influencers),
  };
}

export async function previewPromotion(couponCode: string, spend: number) {
  const db = getDb();
  const code = couponCode.trim().toUpperCase();
  const rules = await db.select().from(promotions).where(eq(promotions.active, true));
  return rules.filter((rule) => {
    if (rule.couponCode && rule.couponCode !== code) return false;
    if (rule.minimumSpend && spend < Number(rule.minimumSpend)) return false;
    return true;
  });
}

export async function applyGifts(orderId: string, actorId?: string) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return;
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  const spend = lines.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0);
  const matches = await previewPromotion(order.couponCodeSnapshot ?? "", spend);
  const missingPolicy = await policy("gift_oos_policy", "ship_without");
  for (const rule of matches) {
    const [already] = await db
      .select()
      .from(appliedPromotions)
      .where(and(eq(appliedPromotions.orderId, orderId), eq(appliedPromotions.promotionId, rule.id)))
      .limit(1);
    if (already) continue;
    const stock = await listStockOnHand();
    const available = Number(stock.find((row) => row.productId === rule.giftProductId)?.onHand ?? 0);
    if (available < rule.giftQuantity) {
      const [fresh] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      const marker = `[מתנה חסרה: ${rule.name}]`;
      if ((fresh?.notes ?? "").includes(marker)) continue;
      await recordAudit({
        userId: actorId,
        action: "gift_oos_at_ingest",
        entityType: "order",
        entityId: orderId,
        detail: rule.name,
      });
      const giftRecipients = parseRecipientList(
        await setting(
          "gift_notice_recipients",
          "tal@playsmart.local, ofir@playsmart.local, shelly@playsmart.local",
        ),
      );
      await sendNotice({
        kind: "gift_out_of_stock",
        recipients: giftRecipients,
        subject: "מתנה חסרה במלאי",
        body: `${rule.name} · ${order.externalId}`,
      });
      const flagged = `${fresh?.notes ?? order.notes ?? ""} ${marker}`.trim();
      await db.update(orders).set({ notes: flagged, updatedAt: new Date() }).where(eq(orders.id, orderId));
      if (missingPolicy === "wait") {
        await db.update(orders).set({ status: "on_hold", updatedAt: new Date() }).where(eq(orders.id, orderId));
      }
      continue;
    }
    await db.insert(orderLines).values({
      orderId,
      productId: rule.giftProductId,
      quantity: rule.giftQuantity,
      type: "gift",
      unitPrice: "0",
    });
    await db.insert(appliedPromotions).values({ orderId, promotionId: rule.id });
  }
}

export async function commissionReport(from?: string, to?: string) {
  const db = getDb();
  const rows = await db
    .select({
      orderId: orders.id,
      code: orders.couponCodeSnapshot,
      status: orders.status,
      discount: orders.discountAmount,
      qty: orderLines.quantity,
      price: orderLines.unitPrice,
      type: orderLines.type,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(orderLines, eq(orderLines.orderId, orders.id));
  const couponRows = await db
    .select({ code: coupons.code, influencer: influencers.name, commission: influencers.commissionValue })
    .from(coupons)
    .leftJoin(influencers, eq(influencers.id, coupons.influencerId));
  const returned = await db.select({ orderId: returns.orderId }).from(returns);
  const returnedIds = new Set(returned.map((row) => row.orderId));
  const byCode = new Map(couponRows.map((row) => [row.code, row]));
  const report = new Map<string, { influencer: string; orders: Set<string>; revenue: number; discount: number; commissionBase: number }>();
  for (const row of rows) {
    if (!row.code || row.type === "gift") continue;
    if (row.status === "cancelled" || returnedIds.has(row.orderId)) continue;
    if (from && row.createdAt < new Date(from)) continue;
    if (to && row.createdAt > new Date(to)) continue;
    const linked = byCode.get(row.code);
    const key = linked?.influencer ?? row.code;
    const current = report.get(key) ?? {
      influencer: key,
      orders: new Set<string>(),
      revenue: 0,
      discount: 0,
      commissionBase: 0,
    };
    const lineRevenue = Number(row.price) * row.qty;
    current.revenue += lineRevenue;
    current.discount += Number(row.discount ?? 0);
    current.commissionBase += lineRevenue;
    report.set(key, current);
  }
  return [...report.values()].map((row) => ({
    influencer: row.influencer,
    revenue: row.revenue,
    discount: row.discount,
    commissionBase: row.commissionBase - row.discount,
  }));
}

export async function reports(filters: { status?: string; productId?: string; from?: string; to?: string }) {
  const db = getDb();
  const orderRows = await db.select().from(orders);
  const counts = new Map<string, number>();
  for (const order of orderRows) {
    if (filters.status && order.status !== filters.status) continue;
    if (filters.from && order.createdAt < new Date(filters.from)) continue;
    if (filters.to && order.createdAt > new Date(filters.to)) continue;
    counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
  }
  const sold = await db
    .select({
      productId: orderLines.productId,
      sku: products.sku,
      qty: sql<number>`coalesce(sum(${orderLines.quantity}), 0)`,
    })
    .from(orderLines)
    .innerJoin(products, eq(products.id, orderLines.productId))
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(sql`${orders.status} <> 'cancelled' and ${orderLines.type} <> 'gift'`)
    .groupBy(orderLines.productId, products.sku);
  const ranked = sold
    .filter((row) => !filters.productId || row.productId === filters.productId)
    .map((row) => ({ sku: row.sku, qty: Number(row.qty) }))
    .sort((a, b) => b.qty - a.qty);
  const stock = (await listStockOnHand())
    .map((row) => ({ sku: row.sku, onHand: row.onHand, available: row.available }))
    .sort((a, b) => b.onHand - a.onHand)
    .slice(0, 8);
  let cashIn = 0;
  const cashByDay = new Map<string, number>();
  for (const order of orderRows) {
    if (order.status === "cancelled") continue;
    if (filters.from && order.createdAt < new Date(filters.from)) continue;
    if (filters.to && order.createdAt > new Date(filters.to)) continue;
    const day = order.createdAt.toISOString().slice(0, 10);
    cashByDay.set(day, cashByDay.get(day) ?? 0);
  }
  const priced = await db
    .select({
      orderId: orderLines.orderId,
      qty: orderLines.quantity,
      price: orderLines.unitPrice,
      type: orderLines.type,
      status: orders.status,
      createdAt: orders.createdAt,
      discount: orders.discountAmount,
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId));
  const seenDiscount = new Set<string>();
  for (const row of priced) {
    if (row.status === "cancelled" || row.type === "gift") continue;
    if (filters.from && row.createdAt < new Date(filters.from)) continue;
    if (filters.to && row.createdAt > new Date(filters.to)) continue;
    const amount = Number(row.price) * row.qty;
    cashIn += amount;
    const day = row.createdAt.toISOString().slice(0, 10);
    cashByDay.set(day, (cashByDay.get(day) ?? 0) + amount);
    if (!seenDiscount.has(row.orderId)) {
      seenDiscount.add(row.orderId);
      cashIn -= Number(row.discount ?? 0);
      cashByDay.set(day, (cashByDay.get(day) ?? 0) - Number(row.discount ?? 0));
    }
  }
  return {
    counts: [...counts.entries()].map(([status, count]) => ({ status, count })),
    bestSellers: ranked.slice(0, 5),
    slowMovers: [...ranked].reverse().slice(0, 5),
    stock,
    cashFlow: {
      total: Math.round(cashIn),
      days: [...cashByDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-8)
        .map(([day, amount]) => ({ day, amount: Math.round(amount) })),
    },
  };
}

export async function recordDeadLetter(kind: string, payload: string, error: string) {
  const row = await writeDeadLetter(kind, payload, error);
  const recipients = parseRecipientList(await setting("ops_notice_recipients", "ofir@playsmart.local"));
  await sendNotice({
    kind: "integration_failed",
    recipients,
    subject: "קריאה חיצונית נכשלה",
    body: error,
  });
  return row;
}

export async function listDeadLetters() {
  const db = getDb();
  return db.select().from(deadLetters).orderBy(desc(deadLetters.createdAt));
}

/** Closes a failure that needs no retry, so it stops asking for attention. */
export async function dismissDeadLetter(id: string, actorId: string) {
  const db = getDb();
  const [row] = await db
    .update(deadLetters)
    .set({ status: "dismissed" })
    .where(and(eq(deadLetters.id, id), eq(deadLetters.status, "open")))
    .returning();
  if (!row) throw new Error("רשומת תור הכשל לא נמצאה");
  await recordAudit({
    userId: actorId,
    action: "dead_letter_dismissed",
    entityType: "dead_letter",
    entityId: id,
  });
}

export async function replayDeadLetter(id: string, actorId: string) {
  const db = getDb();
  const [row] = await db.select().from(deadLetters).where(eq(deadLetters.id, id)).limit(1);
  if (!row) throw new Error("רשומת תור הכשל לא נמצאה");
  if (row.kind.startsWith("notify:")) {
    const payload = JSON.parse(row.payload) as {
      kind: string;
      channel: NotifyChannel;
      recipients: string[];
      subject: string;
      body: string;
    };
    const sent = await replayNotify({
      kind: payload.kind,
      channel: payload.channel,
      recipients: payload.recipients,
      subject: payload.subject,
      body: payload.body,
      sender: await setting("email_sender", "warehouse@playsmart.local"),
    });
    if (sent.status === "failed") {
      throw new Error(sent.error ?? "ההרצה מחדש נכשלה");
    }
  }
  await db.update(deadLetters).set({ status: "replayed" }).where(eq(deadLetters.id, id));
  await recordAudit({
    userId: actorId,
    action: "dead_letter_replayed",
    entityType: "dead_letter",
    entityId: id,
  });
}

export async function listMessages() {
  const db = getDb();
  return db.select().from(outboundMessages).orderBy(desc(outboundMessages.createdAt));
}

export async function pushChannelUpdate(orderId: string) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return;
  const [channel] = await db.select().from(channels).where(eq(channels.id, order.channelId)).limit(1);
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  const stock = await listStockOnHand();
  const onHand = lines.map((line) => {
    const row = stock.find((item) => item.productId === line.productId);
    return `${row?.sku ?? line.productId}:${row?.onHand ?? 0}`;
  });
  const [parcel] = await db.select().from(parcels).where(eq(parcels.orderId, orderId)).limit(1);
  await sendNotice({
    kind: "channel_update",
    recipients: [`channel:${channel?.name ?? "website"}`],
    subject: `עדכון ערוץ ${order.externalId}`,
    body: `onHand ${onHand.join(", ")} · tracking ${parcel?.tracking ?? ""} · status ${order.status}`,
  });
}

export async function undoStockAdjustment(transactionId: string, actorId: string) {
  const db = getDb();
  const [txn] = await db
    .select()
    .from(inventoryTransactions)
    .where(eq(inventoryTransactions.id, transactionId))
    .limit(1);
  if (!txn || txn.type !== "adjustment") throw new Error("תיקון המלאי לא נמצא");
  await db.insert(inventoryTransactions).values({
    type: "adjustment",
    productId: txn.productId,
    fromLocationId: txn.toLocationId,
    toLocationId: txn.fromLocationId,
    quantity: txn.quantity,
    userId: actorId,
    reason: "audit undo — adjustment",
    sourceType: "audit_undo",
    sourceId: transactionId,
  });
}

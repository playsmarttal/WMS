import {
  bigint,
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** PoC tables only: catalog, locations, orders, pick, pack, ledger, roles. */

export const orderTypeEnum = pgEnum("order_type", ["standard", "same_day"]);
export const orderStatusEnum = pgEnum("order_status", [
  "new",
  "awaiting_stock",
  "waiting_for_picking",
  "in_picking",
  "waiting_for_packing",
  "in_packing",
  "labeled",
  "handed_to_carrier",
  "handed_over",
  "on_hold",
  "cancelled",
]);
export const deliveryMethodEnum = pgEnum("delivery_method", [
  "courier",
  "store_run",
  "self_pickup",
]);
export const orderLineTypeEnum = pgEnum("order_line_type", [
  "purchased",
  "gift",
]);
export const priceTierEnum = pgEnum("price_tier", ["consumer", "store"]);
export const sizeClassEnum = pgEnum("size_class", ["small", "medium", "large"]);
export const locationTypeEnum = pgEnum("location_type", [
  "pick",
  "bulk",
  "returns",
  "quarantine",
]);
export const inventoryTxnTypeEnum = pgEnum("inventory_txn_type", [
  "opening_balance",
  "receipt",
  "putaway",
  "move",
  "pick",
  "pack",
  "ship",
  "return",
  "adjustment",
]);
export const stockAllocationStatusEnum = pgEnum("stock_allocation_status", [
  "reserved",
  "picked",
  "released",
]);
export const pickTaskStatusEnum = pgEnum("pick_task_status", [
  "open",
  "in_progress",
  "completed",
  "cancelled",
]);
export const pickTaskLineStatusEnum = pgEnum("pick_task_line_status", [
  "pending",
  "picked",
  "short",
]);
export const packTaskStatusEnum = pgEnum("pack_task_status", [
  "open",
  "in_progress",
  "completed",
  "cancelled",
  "exception",
]);
export const packTaskLineStatusEnum = pgEnum("pack_task_line_status", [
  "pending",
  "verified",
  "mismatch",
]);
export const parcelStatusEnum = pgEnum("parcel_status", [
  "labeled",
  "handed_over",
  "failed",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  username: text("username"),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  googleSubject: text("google_subject"),
  active: boolean("active").notNull().default(true),
  /** Raised to end every session this person has open. */
  sessionVersion: integer("session_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const roles = pgTable("roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  permissions: text("permissions").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const userRoles = pgTable("user_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  roleId: uuid("role_id")
    .notNull()
    .references(() => roles.id),
});

export const products = pgTable("products", {
  id: uuid("id").defaultRandom().primaryKey(),
  sku: text("sku").notNull().unique(),
  barcode: text("barcode").notNull(),
  description: text("description").notNull(),
  imageUrl: text("image_url"),
  sizeClass: sizeClassEnum("size_class").notNull().default("small"),
  lengthCm: numeric("length_cm"),
  widthCm: numeric("width_cm"),
  heightCm: numeric("height_cm"),
  consumerPrice: numeric("consumer_price").notNull(),
  storePrice: numeric("store_price"),
  recommendedAge: text("recommended_age"),
  giftEligible: boolean("gift_eligible").notNull().default(false),
  supplierName: text("supplier_name"),
  firstReceivedAt: timestamp("first_received_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const locations = pgTable("locations", {
  id: uuid("id").defaultRandom().primaryKey(),
  row: text("row").notNull(),
  column: text("column").notNull(),
  bin: text("bin").notNull(),
  locationType: locationTypeEnum("location_type").notNull().default("pick"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const channels = pgTable("channels", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const stations = pgTable("stations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const baskets = pgTable("baskets", {
  id: uuid("id").defaultRandom().primaryKey(),
  barcode: text("barcode").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const orders = pgTable("orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id),
  externalId: text("external_id").notNull().unique(),
  type: orderTypeEnum("type").notNull().default("standard"),
  status: orderStatusEnum("status").notNull().default("new"),
  priceTier: priceTierEnum("price_tier").notNull().default("consumer"),
  notes: text("notes"),
  recipientName: text("recipient_name").notNull(),
  recipientPhone: text("recipient_phone").notNull(),
  /** For operations and sales only. Picking, packing and couriers never receive it. */
  recipientEmail: text("recipient_email"),
  shipStreet: text("ship_street").notNull(),
  shipHouseNumber: text("ship_house_number"),
  shipFloor: text("ship_floor"),
  shipApartment: text("ship_apartment"),
  shipCity: text("ship_city").notNull(),
  shipPostalCode: text("ship_postal_code"),
  couponCodeSnapshot: text("coupon_code_snapshot"),
  discountAmount: numeric("discount_amount"),
  deliveryMethod: deliveryMethodEnum("delivery_method").notNull().default("courier"),
  deliveryInstruction: text("delivery_instruction"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const orderLines = pgTable("order_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  quantity: integer("quantity").notNull(),
  type: orderLineTypeEnum("type").notNull().default("purchased"),
  unitPrice: numeric("unit_price").notNull(),
  lineDiscount: numeric("line_discount").notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const orderStatusHistory = pgTable("order_status_history", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  status: orderStatusEnum("status").notNull(),
  userId: uuid("user_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const stockAllocations = pgTable("stock_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderLineId: uuid("order_line_id")
    .notNull()
    .references(() => orderLines.id),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id),
  quantity: integer("quantity").notNull(),
  status: stockAllocationStatusEnum("status").notNull().default("reserved"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const inventoryTransactions = pgTable("inventory_transactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: inventoryTxnTypeEnum("type").notNull(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  fromLocationId: uuid("from_location_id").references(() => locations.id),
  toLocationId: uuid("to_location_id").references(() => locations.id),
  quantity: integer("quantity").notNull(),
  userId: uuid("user_id").references(() => users.id),
  stationId: uuid("station_id").references(() => stations.id),
  reason: text("reason"),
  sourceType: text("source_type"),
  sourceId: text("source_id"),
  clientScanId: text("client_scan_id").unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** POC9. One row per successful scan; client_scan_id makes a replay a no-op. */
export const scanEvents = pgTable("scan_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: text("kind").notNull(),
  clientScanId: text("client_scan_id").notNull().unique(),
  durationMs: integer("duration_ms").notNull(),
  userId: uuid("user_id").references(() => users.id),
  entityId: text("entity_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pickTasks = pgTable("pick_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  basketId: uuid("basket_id").references(() => baskets.id),
  pickerId: uuid("picker_id").references(() => users.id),
  status: pickTaskStatusEnum("status").notNull().default("open"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pickTaskLines = pgTable("pick_task_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  pickTaskId: uuid("pick_task_id")
    .notNull()
    .references(() => pickTasks.id),
  orderLineId: uuid("order_line_id")
    .notNull()
    .references(() => orderLines.id),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id),
  expectedQty: integer("expected_qty").notNull(),
  pickedQty: integer("picked_qty").notNull().default(0),
  locationScanned: boolean("location_scanned").notNull().default(false),
  status: pickTaskLineStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const packTasks = pgTable("pack_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  basketId: uuid("basket_id").references(() => baskets.id),
  packerId: uuid("packer_id").references(() => users.id),
  stationId: uuid("station_id").references(() => stations.id),
  status: packTaskStatusEnum("status").notNull().default("open"),
  cancelReason: text("cancel_reason"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const packTaskLines = pgTable("pack_task_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  packTaskId: uuid("pack_task_id")
    .notNull()
    .references(() => packTasks.id),
  orderLineId: uuid("order_line_id")
    .notNull()
    .references(() => orderLines.id),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  expectedQty: integer("expected_qty").notNull(),
  scannedQty: integer("scanned_qty").notNull().default(0),
  status: packTaskLineStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const parcels = pgTable("parcels", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id),
  packTaskId: uuid("pack_task_id").references(() => packTasks.id),
  carrierName: text("carrier_name"),
  tracking: text("tracking"),
  labelUrl: text("label_url"),
  status: parcelStatusEnum("status").notNull().default("labeled"),
  handoverAt: timestamp("handover_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const boxSizes = pgTable("box_sizes", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  lengthCm: numeric("length_cm").notNull(),
  widthCm: numeric("width_cm").notNull(),
  heightCm: numeric("height_cm").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** PoC audit trail of user actions (USR-4 / LAB-1). */
export const auditEvents = pgTable("audit_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const purchaseOrderStatusEnum = pgEnum("purchase_order_status", [
  "draft",
  "sent",
  "partly_received",
  "received",
  "closed",
]);
export const receiptStatusEnum = pgEnum("receipt_status", ["open", "posted", "cancelled"]);
export const returnStatusEnum = pgEnum("return_status", [
  "requested",
  "received",
  "inspected",
  "closed",
]);
export const countTaskStatusEnum = pgEnum("count_task_status", [
  "open",
  "counted",
  "approved",
  "rejected",
]);

export const suppliers = pgTable("suppliers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  phone: text("phone"),
  email: text("email"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const purchaseOrders = pgTable("purchase_orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
  status: purchaseOrderStatusEnum("status").notNull().default("draft"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const purchaseOrderLines = pgTable("purchase_order_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  purchaseOrderId: uuid("purchase_order_id").notNull().references(() => purchaseOrders.id),
  productId: uuid("product_id").notNull().references(() => products.id),
  quantity: integer("quantity").notNull(),
  unitCost: numeric("unit_cost"),
});

export const receipts = pgTable("receipts", {
  id: uuid("id").defaultRandom().primaryKey(),
  purchaseOrderId: uuid("purchase_order_id").notNull().references(() => purchaseOrders.id),
  status: receiptStatusEnum("status").notNull().default("open"),
  receivedBy: uuid("received_by").references(() => users.id),
  receivedAt: timestamp("received_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const receiptLines = pgTable("receipt_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  receiptId: uuid("receipt_id").notNull().references(() => receipts.id),
  productId: uuid("product_id").notNull().references(() => products.id),
  expectedQty: integer("expected_qty").notNull(),
  receivedQty: integer("received_qty").notNull().default(0),
  damagedQty: integer("damaged_qty").notNull().default(0),
  locationId: uuid("location_id").references(() => locations.id),
});

export const returns = pgTable("returns", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  status: returnStatusEnum("status").notNull().default("requested"),
  reason: text("reason"),
  supplierReturn: boolean("supplier_return").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const returnLines = pgTable("return_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  returnId: uuid("return_id").notNull().references(() => returns.id),
  productId: uuid("product_id").notNull().references(() => products.id),
  quantity: integer("quantity").notNull(),
  condition: text("condition").notNull().default("new"),
  disposition: text("disposition").notNull().default("restock"),
  locationId: uuid("location_id").references(() => locations.id),
});

export const countTasks = pgTable("count_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  locationId: uuid("location_id").references(() => locations.id),
  productId: uuid("product_id").references(() => products.id),
  basketBarcode: text("basket_barcode"),
  expectedQty: integer("expected_qty").notNull().default(0),
  countedQty: integer("counted_qty"),
  status: countTaskStatusEnum("status").notNull().default("open"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const policies = pgTable("policies", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const influencers = pgTable("influencers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  commissionValue: numeric("commission_value").notNull().default("10"),
  active: boolean("active").notNull().default(true),
});

export const coupons = pgTable("coupons", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  influencerId: uuid("influencer_id").references(() => influencers.id),
  discountValue: numeric("discount_value").notNull().default("0"),
  active: boolean("active").notNull().default(true),
});

export const promotions = pgTable("promotions", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  giftProductId: uuid("gift_product_id").notNull().references(() => products.id),
  giftQuantity: integer("gift_quantity").notNull().default(1),
  couponCode: text("coupon_code"),
  minimumSpend: numeric("minimum_spend"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appliedPromotions = pgTable("applied_promotions", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  promotionId: uuid("promotion_id").notNull().references(() => promotions.id),
});

export const outboundMessages = pgTable("outbound_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: text("kind").notNull(),
  channel: text("channel").notNull().default("email"),
  sender: text("sender").notNull(),
  recipients: text("recipients").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("recorded"),
  attempts: integer("attempts").notNull().default(1),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** An empty address follows the user's own details. */
export const noticePeople = pgTable("notice_people", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  kinds: text("kinds").array().notNull().default([]),
  channels: text("channels").array().notNull().default([]),
  email: text("email"),
  telegram: text("telegram"),
  whatsapp: text("whatsapp"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Personal details and table choices. Separate from users, so sign-in never depends on them. */
export const userDetails = pgTable("user_details", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  telegram: text("telegram"),
  rowsPerPage: integer("rows_per_page"),
  pageRows: jsonb("page_rows").$type<Record<string, number>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** People and groups who get alerts and are not users. */
export const noticeContacts = pgTable("notice_contacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  kinds: text("kinds").array().notNull().default([]),
  channels: text("channels").array().notNull().default([]),
  email: text("email"),
  telegram: text("telegram"),
  whatsapp: text("whatsapp"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A supplier's usual delivery time for a product, when someone sets it by hand. */
export const productLeadTimes = pgTable("product_lead_times", {
  productId: uuid("product_id").primaryKey().references(() => products.id, { onDelete: "cascade" }),
  days: integer("days").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** When an open purchase order is expected, when someone sets it by hand. */
export const purchaseOrderDates = pgTable("purchase_order_dates", {
  purchaseOrderId: uuid("purchase_order_id").primaryKey().references(() => purchaseOrders.id, { onDelete: "cascade" }),
  expectedOn: date("expected_on").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One-time links to the Telegram bot. The notify service fills in who opened one. */
export const telegramLinks = pgTable("telegram_links", {
  codeHash: text("code_hash").primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  chatId: text("chat_id"),
  chatName: text("chat_name"),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Who may ask the Claude bot for changes. The levels are in modules/code-bot/config.ts. */
export const codeBotMembers = pgTable("code_bot_members", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  level: smallint("level").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One change that was asked for through the Claude bot, from the request to staging. */
export const codeChanges = pgTable(
  "code_changes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id),
    issue: integer("issue").unique(),
    title: text("title").notNull(),
    request: text("request").notNull(),
    status: text("status").$type<CodeChangeStatus>().notNull().default("draft"),
    files: jsonb("files").$type<string[]>().notNull().default([]),
    screens: jsonb("screens").$type<string[]>().notNull().default([]),
    summary: text("summary"),
    error: text("error"),
    onTrial: boolean("on_trial").notNull().default(false),
    fixes: uuid("fixes").references((): AnyPgColumn => codeChanges.id, { onDelete: "cascade" }),
    tries: integer("tries").notNull().default(0),
    lastComment: bigint("last_comment", { mode: "number" }).notNull().default(0),
    stageHours: integer("stage_hours"),
    stageUntil: timestamp("stage_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("code_changes_one_on_staging")
      .on(sql`(true)`)
      .where(sql`${table.status} in ('staging_start', 'staging', 'staging_end')`),
  ],
);

export type CodeChangeStatus =
  | "draft" // shown to the person, waits for approval
  | "building"
  | "failed"
  | "ready" // built, with pictures
  | "trial" // on the trial site, or on its way there
  | "queued" // waits for staging
  | "staging_start"
  | "staging"
  | "staging_end"
  | "kept" // stays on staging for the release
  | "stuck" // could not be taken off staging
  | "cancelled";

export const deadLetters = pgTable("dead_letters", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: text("kind").notNull(),
  payload: text("payload").notNull(),
  error: text("error").notNull(),
  attempts: integer("attempts").notNull().default(3),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orderChangeRequests = pgTable("order_change_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  kind: text("kind").notNull(),
  detail: text("detail"),
  status: text("status").notNull().default("pending"),
  requestedBy: uuid("requested_by").references(() => users.id),
  decidedBy: uuid("decided_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Sign-in secrets have their own tables, so a list of users never includes them. */
export const userPasswords = pgTable("user_passwords", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
  failedCount: integer("failed_count").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const passwordLinks = pgTable("password_links", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  source: text("source").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const passkeys = pgTable("passkeys", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  publicKey: text("public_key").notNull(),
  counter: bigint("counter", { mode: "number" }).notNull().default(0),
  transports: text("transports").notNull().default(""),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const passkeyChallenges = pgTable("passkey_challenges", {
  challenge: text("challenge").primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

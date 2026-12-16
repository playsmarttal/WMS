import {
  boolean,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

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
  "on_hold",
  "cancelled",
]);
export const orderLineTypeEnum = pgEnum("order_line_type", [
  "purchased",
  "gift",
]);
export const priceTierEnum = pgEnum("price_tier", ["consumer", "store"]);
export const sizeClassEnum = pgEnum("size_class", ["small", "large"]);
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
  email: text("email").notNull().unique(),
  phone: text("phone"),
  active: boolean("active").notNull().default(true),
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
  shipStreet: text("ship_street").notNull(),
  shipHouseNumber: text("ship_house_number"),
  shipFloor: text("ship_floor"),
  shipApartment: text("ship_apartment"),
  shipCity: text("ship_city").notNull(),
  shipPostalCode: text("ship_postal_code"),
  couponCodeSnapshot: text("coupon_code_snapshot"),
  discountAmount: numeric("discount_amount"),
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

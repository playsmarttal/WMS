import { config } from "dotenv";
import { and, eq, sql } from "drizzle-orm";
import { applyGuards } from "./guards";
import { getDb } from "./index";
import { STOREFRONT_PRODUCTS } from "./storefront-catalog";
import {
  auditEvents,
  baskets,
  boxSizes,
  channels,
  inventoryTransactions,
  locations,
  orderLines,
  orderStatusHistory,
  orders,
  packTaskLines,
  packTasks,
  parcels,
  pickTaskLines,
  pickTasks,
  products,
  roles,
  scanEvents,
  stations,
  stockAllocations,
  userRoles,
  users,
} from "./schema";

config({ path: ".env.local" });

type SizeClass = "small" | "large";
type OrderType = "standard" | "same_day";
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

async function ensureRole(name: string, permissions: string[]) {
  const db = getDb();
  const existing = await db.select().from(roles).where(eq(roles.name, name)).limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db.insert(roles).values({ name, permissions }).returning();
  return row;
}

async function ensureUser(name: string, email: string, phone: string) {
  const db = getDb();
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const username = email.split("@")[0];
  if (existing[0]) {
    if (existing[0].name !== name || existing[0].username !== username) {
      await db
        .update(users)
        .set({ name, username, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id));
    }
    return { ...existing[0], name, username };
  }
  const [row] = await db.insert(users).values({ name, email, phone, username }).returning();
  return row;
}

/** Drop a person who is not on the floor. Their rows move to the warehouse worker. */
async function removeUser(email: string, replacementId: string) {
  const db = getDb();
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const person = existing[0];
  if (!person) return;
  await db
    .update(pickTasks)
    .set({ pickerId: replacementId, updatedAt: new Date() })
    .where(eq(pickTasks.pickerId, person.id));
  await db
    .update(packTasks)
    .set({ packerId: replacementId, updatedAt: new Date() })
    .where(eq(packTasks.packerId, person.id));
  await db.execute(
    sql`ALTER TABLE inventory_transactions DISABLE TRIGGER inventory_transactions_no_update`,
  );
  try {
    await db
      .update(inventoryTransactions)
      .set({ userId: replacementId })
      .where(eq(inventoryTransactions.userId, person.id));
  } finally {
    await db.execute(
      sql`ALTER TABLE inventory_transactions ENABLE TRIGGER inventory_transactions_no_update`,
    );
  }
  await db
    .update(scanEvents)
    .set({ userId: replacementId })
    .where(eq(scanEvents.userId, person.id));
  await db
    .update(auditEvents)
    .set({ userId: replacementId })
    .where(eq(auditEvents.userId, person.id));
  await db
    .update(orderStatusHistory)
    .set({ userId: replacementId })
    .where(eq(orderStatusHistory.userId, person.id));
  await db.delete(userRoles).where(eq(userRoles.userId, person.id));
  await db.delete(users).where(eq(users.id, person.id));
}

async function setUserRoles(userId: string, roleIds: string[]) {
  const db = getDb();
  const existing = await db
    .select()
    .from(userRoles)
    .where(eq(userRoles.userId, userId));
  const want = new Set(roleIds);
  for (const link of existing) {
    if (!want.has(link.roleId)) {
      await db.delete(userRoles).where(eq(userRoles.id, link.id));
    }
  }
  const have = new Set(existing.map((link) => link.roleId));
  for (const roleId of roleIds) {
    if (!have.has(roleId)) {
      await db.insert(userRoles).values({ userId, roleId });
    }
  }
}

async function ensureChannel(name: string) {
  const db = getDb();
  const existing = await db
    .select()
    .from(channels)
    .where(eq(channels.name, name))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db.insert(channels).values({ name }).returning();
  return row;
}

async function ensureLocation(input: {
  row: string;
  column: string;
  bin: string;
  locationType: "pick" | "bulk" | "returns" | "quarantine";
}) {
  const db = getDb();
  const existing = await db
    .select()
    .from(locations)
    .where(
      and(
        eq(locations.row, input.row),
        eq(locations.column, input.column),
        eq(locations.bin, input.bin),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db.insert(locations).values(input).returning();
  return row;
}

async function ensureStation(name: string) {
  const db = getDb();
  const existing = await db
    .select()
    .from(stations)
    .where(eq(stations.name, name))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db.insert(stations).values({ name }).returning();
  return row;
}

async function ensureBasket(barcode: string) {
  const db = getDb();
  const existing = await db
    .select()
    .from(baskets)
    .where(eq(baskets.barcode, barcode))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db.insert(baskets).values({ barcode }).returning();
  return row;
}

async function ensureProduct(item: {
  sku: string;
  barcode: string;
  description: string;
  sizeClass: SizeClass;
  consumerPrice: string;
  storePrice: string;
  recommendedAge: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  giftEligible?: boolean;
}) {
  const db = getDb();
  const existing = await db
    .select()
    .from(products)
    .where(eq(products.sku, item.sku))
    .limit(1);
  if (existing[0]) return existing[0];
  const [row] = await db
    .insert(products)
    .values({
      ...item,
      giftEligible: item.giftEligible ?? true,
      firstReceivedAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
    })
    .returning();
  return row;
}

async function ensureOpeningStock(
  productId: string,
  sku: string,
  locationId: string,
  quantity: number,
) {
  const db = getDb();
  const already = await db
    .select()
    .from(inventoryTransactions)
    .where(eq(inventoryTransactions.clientScanId, `seed-open-${sku}`))
    .limit(1);
  if (already[0]) return;
  await db.insert(inventoryTransactions).values({
    type: "opening_balance",
    productId,
    toLocationId: locationId,
    quantity,
    reason: "opening balance",
    sourceType: "seed",
    sourceId: "seed-v2",
    clientScanId: `seed-open-${sku}`,
  });
}

type ProductRow = Awaited<ReturnType<typeof ensureProduct>>;

async function ensureDemoOrder(input: {
  channelId: string;
  externalId: string;
  type: OrderType;
  status: OrderStatus;
  priceTier?: "consumer" | "store";
  recipientName: string;
  recipientPhone: string;
  city: string;
  street: string;
  house: string;
  floor?: string;
  apartment?: string;
  notes?: string | null;
  coupon?: string | null;
  lines: Array<{
    product: ProductRow;
    qty: number;
    type?: "purchased" | "gift";
  }>;
  allocate?: boolean;
  locationId: string;
}) {
  const db = getDb();
  const found = await db
    .select()
    .from(orders)
    .where(eq(orders.externalId, input.externalId))
    .limit(1);
  if (found[0]) {
    return { order: found[0], created: false as const, lines: [] as Array<{ id: string; productId: string; quantity: number; type: "purchased" | "gift" }> };
  }

  const [order] = await db
    .insert(orders)
    .values({
      channelId: input.channelId,
      externalId: input.externalId,
      type: input.type,
      status: input.status,
      priceTier: input.priceTier ?? "consumer",
      notes: input.notes ?? null,
      couponCodeSnapshot: input.coupon ?? null,
      recipientName: input.recipientName,
      recipientPhone: input.recipientPhone,
      shipStreet: input.street,
      shipHouseNumber: input.house,
      shipFloor: input.floor ?? null,
      shipApartment: input.apartment ?? null,
      shipCity: input.city,
      shipPostalCode: "0000000",
    })
    .returning();

  const lines: Array<{
    id: string;
    productId: string;
    quantity: number;
    type: "purchased" | "gift";
  }> = [];

  for (const line of input.lines) {
    const lineType = line.type ?? "purchased";
    const unitPrice =
      lineType === "gift"
        ? "0"
        : input.priceTier === "store"
          ? line.product.storePrice ?? line.product.consumerPrice
          : line.product.consumerPrice;
    const [ol] = await db
      .insert(orderLines)
      .values({
        orderId: order.id,
        productId: line.product.id,
        quantity: line.qty,
        type: lineType,
        unitPrice,
      })
      .returning();
    lines.push({
      id: ol.id,
      productId: line.product.id,
      quantity: line.qty,
      type: lineType,
    });

    if (input.allocate !== false && input.status !== "awaiting_stock") {
      await db.insert(stockAllocations).values({
        orderLineId: ol.id,
        productId: line.product.id,
        locationId: input.locationId,
        quantity: line.qty,
        status:
          input.status === "cancelled" || input.status === "on_hold"
            ? "released"
            : ["waiting_for_packing", "in_packing", "labeled", "handed_to_carrier"].includes(
                  input.status,
                )
              ? "picked"
              : "reserved",
      });
    }
  }

  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    status: input.status,
    userId: null,
  });

  return { order, created: true as const, lines };
}

async function main() {
  const db = getDb();

  const pickerRole = await ensureRole("picker", ["pick", "view_queue"]);
  const packerRole = await ensureRole("packer", ["pack", "handover"]);
  const opsRole = await ensureRole("ops", ["ops", "audit", "stock", "handover"]);
  const salesRole = await ensureRole("sales", ["order_entry", "dashboard"]);
  const marketingRole = await ensureRole("marketing", ["dashboard", "stock"]);
  const adminRole = await ensureRole("admin", ["admin"]);

  const tal = await ensureUser("טל · מנכ״ל", "tal@playsmart.local", "0500000010");
  const shelly = await ensureUser("שלי · שיווק", "shelly@playsmart.local", "0500000011");
  const ofir = await ensureUser("אופיר · לוגיסטיקה ואופרציה", "ofir@playsmart.local", "0500000003");
  const or = await ensureUser("אור · מכירות", "or@playsmart.local", "0500000002");
  const rotem = await ensureUser("רותם · מחסן", "rotem@playsmart.local", "0500000001");
  const ben = await ensureUser("בן · מפתח", "ben@playsmart.local", "0500000012");

  await setUserRoles(tal.id, [adminRole.id]);
  await setUserRoles(shelly.id, [marketingRole.id]);
  await setUserRoles(ofir.id, [opsRole.id]);
  await setUserRoles(or.id, [salesRole.id]);
  await setUserRoles(rotem.id, [pickerRole.id, packerRole.id]);
  await setUserRoles(ben.id, [adminRole.id]);

  for (const box of [
    { name: "S", lengthCm: "20", widthCm: "15", heightCm: "10" },
    { name: "M", lengthCm: "35", widthCm: "25", heightCm: "20" },
    { name: "L", lengthCm: "50", widthCm: "40", heightCm: "30" },
    { name: "XL", lengthCm: "70", widthCm: "50", heightCm: "40" },
  ]) {
    const found = await db
      .select()
      .from(boxSizes)
      .where(eq(boxSizes.name, box.name))
      .limit(1);
    if (!found[0]) await db.insert(boxSizes).values(box);
  }

  const packStation1 = await ensureStation("עמדת אריזה 1");
  await ensureStation("עמדת אריזה 2");
  await ensureStation("עמדת מסירה");

  const website = await ensureChannel("website");
  await ensureChannel("bug");
  await ensureChannel("mirakl");
  const salesChannel = await ensureChannel("sales_agent");

  const locA = await ensureLocation({
    row: "A",
    column: "01",
    bin: "01",
    locationType: "pick",
  });
  const locB = await ensureLocation({
    row: "B",
    column: "02",
    bin: "01",
    locationType: "pick",
  });
  const locBulk = await ensureLocation({
    row: "C",
    column: "01",
    bin: "01",
    locationType: "bulk",
  });
  await ensureLocation({
    row: "R",
    column: "01",
    bin: "01",
    locationType: "returns",
  });
  await ensureLocation({
    row: "Q",
    column: "01",
    bin: "01",
    locationType: "quarantine",
  });

  const catalog = [
    {
      sku: "PS-1001",
      barcode: "7290001001001",
      description: "קוביות עץ צבעוניות",
      sizeClass: "small" as const,
      consumerPrice: "89.90",
      storePrice: "45.00",
      recommendedAge: "3+",
      lengthCm: "20",
      widthCm: "15",
      heightCm: "10",
    },
    {
      sku: "PS-1002",
      barcode: "7290001001002",
      description: "מכונית שלט רחוק",
      sizeClass: "large" as const,
      consumerPrice: "199.00",
      storePrice: "99.00",
      recommendedAge: "6+",
      lengthCm: "40",
      widthCm: "25",
      heightCm: "18",
    },
    {
      sku: "PS-1003",
      barcode: "7290001001003",
      description: "פאזל 100 חלקים",
      sizeClass: "small" as const,
      consumerPrice: "49.90",
      storePrice: "25.00",
      recommendedAge: "5+",
      lengthCm: "25",
      widthCm: "20",
      heightCm: "5",
    },
    {
      sku: "PS-1004",
      barcode: "7290001001004",
      description: "בובת בד רכה",
      sizeClass: "small" as const,
      consumerPrice: "69.90",
      storePrice: "35.00",
      recommendedAge: "0+",
      lengthCm: "30",
      widthCm: "18",
      heightCm: "12",
    },
    {
      sku: "PS-1005",
      barcode: "7290001001005",
      description: "ערכת ניסויים במדעים",
      sizeClass: "large" as const,
      consumerPrice: "149.00",
      storePrice: "75.00",
      recommendedAge: "8+",
      lengthCm: "35",
      widthCm: "28",
      heightCm: "12",
    },
    {
      sku: "PS-1006",
      barcode: "7290001001006",
      description: "כדור גומי קופצני",
      sizeClass: "small" as const,
      consumerPrice: "19.90",
      storePrice: "10.00",
      recommendedAge: "3+",
      lengthCm: "8",
      widthCm: "8",
      heightCm: "8",
      giftEligible: true,
    },
    {
      sku: "PS-1007",
      barcode: "7290001001007",
      description: "רכבת עץ עם מסילה",
      sizeClass: "large" as const,
      consumerPrice: "249.00",
      storePrice: "125.00",
      recommendedAge: "3+",
      lengthCm: "55",
      widthCm: "30",
      heightCm: "15",
    },
    {
      sku: "PS-1008",
      barcode: "7290001001008",
      description: "משחק זיכרון חיות",
      sizeClass: "small" as const,
      consumerPrice: "39.90",
      storePrice: "20.00",
      recommendedAge: "4+",
      lengthCm: "18",
      widthCm: "12",
      heightCm: "4",
    },
  ];

  const insertedProducts: ProductRow[] = [];
  for (const item of catalog) {
    const product = await ensureProduct(item);
    insertedProducts.push(product);
    await ensureOpeningStock(product.id, product.sku, locA.id, 80);
  }
  // Extra bulk stock for a couple SKUs
  await ensureOpeningStock(
    insertedProducts[1].id,
    `${insertedProducts[1].sku}-bulk`,
    locBulk.id,
    40,
  );
  await ensureOpeningStock(
    insertedProducts[6].id,
    `${insertedProducts[6].sku}-b`,
    locB.id,
    25,
  );
  for (const item of STOREFRONT_PRODUCTS) {
    if (insertedProducts.some((product) => product.sku === item.sku)) continue;
    const product = await ensureProduct({
      sku: item.sku,
      barcode: item.barcode,
      description: item.description,
      sizeClass: item.sizeClass,
      consumerPrice: item.consumerPrice,
      storePrice: item.storePrice,
      recommendedAge: item.recommendedAge,
      lengthCm: item.lengthCm,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      giftEligible: item.giftEligible,
    });
    insertedProducts.push(product);
    await ensureOpeningStock(product.id, product.sku, locA.id, 40);
  }

  const basketCodes = [
    "BASKET-01",
    "BASKET-02",
    "BASKET-03",
    "BASKET-04",
    "BASKET-05",
    "BASKET-06",
  ];
  const basketRows = [];
  for (const code of basketCodes) {
    basketRows.push(await ensureBasket(code));
  }

  // --- Pick queue / ops diversity ---
  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-SAME-DAY-1",
    type: "same_day",
    status: "waiting_for_picking",
    recipientName: "נועה כהן",
    recipientPhone: "0521111111",
    city: "תל אביב",
    street: "דיזנגוף",
    house: "100",
    notes: "עטיפת מתנה",
    lines: [
      { product: insertedProducts[0], qty: 1 },
      { product: insertedProducts[2], qty: 2 },
    ],
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-STD-1",
    type: "standard",
    status: "waiting_for_picking",
    recipientName: "יוסי לוי",
    recipientPhone: "0532222222",
    city: "חיפה",
    street: "הרצל",
    house: "12",
    lines: [{ product: insertedProducts[1], qty: 1 }],
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-STD-2",
    type: "standard",
    status: "waiting_for_picking",
    recipientName: "מיכל אברהם",
    recipientPhone: "0543333333",
    city: "ירושלים",
    street: "יפו",
    house: "5",
    lines: [
      { product: insertedProducts[0], qty: 1 },
      { product: insertedProducts[1], qty: 1 },
    ],
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-SAME-DAY-2",
    type: "same_day",
    status: "waiting_for_picking",
    recipientName: "דניאל פרץ",
    recipientPhone: "0504444444",
    city: "רמת גן",
    street: "ביאליק",
    house: "22",
    floor: "3",
    apartment: "8",
    notes: "למסור לשכן אם אין בבית",
    coupon: "SHELLY10",
    lines: [
      { product: insertedProducts[4], qty: 1 },
      { product: insertedProducts[5], qty: 1, type: "gift" },
    ],
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: salesChannel.id,
    externalId: "SEED-STORE-1",
    type: "standard",
    status: "waiting_for_picking",
    priceTier: "store",
    recipientName: "חנות צעצועים · נתניה",
    recipientPhone: "09-8887766",
    city: "נתניה",
    street: "הרצל",
    house: "50",
    notes: "משלוח לחנות · B2B",
    lines: [
      { product: insertedProducts[0], qty: 4 },
      { product: insertedProducts[7], qty: 6 },
    ],
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-AWAIT-1",
    type: "standard",
    status: "awaiting_stock",
    recipientName: "עדי שמעון",
    recipientPhone: "0525555555",
    city: "באר שבע",
    street: "רגר",
    house: "1",
    lines: [{ product: insertedProducts[6], qty: 2 }],
    allocate: false,
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-HOLD-1",
    type: "standard",
    status: "on_hold",
    recipientName: "רון כץ",
    recipientPhone: "0536666666",
    city: "פתח תקווה",
    street: "רוטשילד",
    house: "7",
    notes: "חסר במדף · ממתין לאופס",
    lines: [{ product: insertedProducts[2], qty: 3 }],
    locationId: locA.id,
  });

  await ensureDemoOrder({
    channelId: website.id,
    externalId: "SEED-CANCEL-1",
    type: "standard",
    status: "cancelled",
    recipientName: "ליאור גולן",
    recipientPhone: "0547777777",
    city: "חולון",
    street: "סוקולוב",
    house: "15",
    lines: [{ product: insertedProducts[3], qty: 1 }],
    locationId: locA.id,
  });

  // --- In picking ---
  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-PICKING-1",
      type: "same_day",
      status: "in_picking",
      recipientName: "תמר אזולאי",
      recipientPhone: "0508888888",
      city: "תל אביב",
      street: "אלנבי",
      house: "40",
      lines: [
        { product: insertedProducts[0], qty: 1 },
        { product: insertedProducts[3], qty: 1 },
      ],
      locationId: locA.id,
    });
    if (demo.created) {
      const [task] = await db
        .insert(pickTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[0].id,
          pickerId: rotem.id,
          status: "in_progress",
          startedAt: new Date(Date.now() - 15 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(pickTaskLines).values({
          pickTaskId: task.id,
          orderLineId: line.id,
          productId: line.productId,
          locationId: locA.id,
          expectedQty: line.quantity,
          pickedQty: line.productId === insertedProducts[0].id ? 1 : 0,
          locationScanned: true,
          status: line.productId === insertedProducts[0].id ? "picked" : "pending",
        });
      }
    }
  }

  // --- Waiting for packing (pack queue) ---
  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-PACK-Q-1",
      type: "same_day",
      status: "waiting_for_packing",
      recipientName: "יעל ברק",
      recipientPhone: "0529999999",
      city: "הרצליה",
      street: "סוקולוב",
      house: "9",
      notes: "עטיפת מתנה",
      lines: [
        { product: insertedProducts[7], qty: 2 },
        { product: insertedProducts[5], qty: 1, type: "gift" },
      ],
      locationId: locA.id,
    });
    if (demo.created) {
      const [task] = await db
        .insert(pickTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[1].id,
          pickerId: rotem.id,
          status: "completed",
          startedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 90 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(pickTaskLines).values({
          pickTaskId: task.id,
          orderLineId: line.id,
          productId: line.productId,
          locationId: locA.id,
          expectedQty: line.quantity,
          pickedQty: line.quantity,
          locationScanned: true,
          status: "picked",
        });
      }
    }
  }

  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-PACK-Q-2",
      type: "standard",
      status: "waiting_for_packing",
      recipientName: "אמיר חדד",
      recipientPhone: "0531010101",
      city: "כפר סבא",
      street: "ויצמן",
      house: "3",
      lines: [{ product: insertedProducts[1], qty: 1 }],
      locationId: locA.id,
    });
    if (demo.created) {
      const [task] = await db
        .insert(pickTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[2].id,
          pickerId: rotem.id,
          status: "completed",
          startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(pickTaskLines).values({
          pickTaskId: task.id,
          orderLineId: line.id,
          productId: line.productId,
          locationId: locB.id,
          expectedQty: line.quantity,
          pickedQty: line.quantity,
          locationScanned: true,
          status: "picked",
        });
      }
    }
  }

  // --- In packing ---
  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-PACKING-1",
      type: "standard",
      status: "in_packing",
      recipientName: "נועם שטרן",
      recipientPhone: "0541212121",
      city: "ראשון לציון",
      street: "הרצל",
      house: "80",
      lines: [
        { product: insertedProducts[2], qty: 1 },
        { product: insertedProducts[4], qty: 1 },
      ],
      locationId: locA.id,
    });
    if (demo.created) {
      const [pick] = await db
        .insert(pickTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[3].id,
          pickerId: rotem.id,
          status: "completed",
          startedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(pickTaskLines).values({
          pickTaskId: pick.id,
          orderLineId: line.id,
          productId: line.productId,
          locationId: locA.id,
          expectedQty: line.quantity,
          pickedQty: line.quantity,
          locationScanned: true,
          status: "picked",
        });
      }
      const [pack] = await db
        .insert(packTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[3].id,
          packerId: rotem.id,
          stationId: packStation1.id,
          status: "in_progress",
          startedAt: new Date(Date.now() - 20 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(packTaskLines).values({
          packTaskId: pack.id,
          orderLineId: line.id,
          productId: line.productId,
          expectedQty: line.quantity,
          scannedQty: line.productId === insertedProducts[2].id ? 1 : 0,
          status: line.productId === insertedProducts[2].id ? "verified" : "pending",
        });
      }
    }
  }

  // --- Labeled (handover queue) ---
  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-LABEL-1",
      type: "same_day",
      status: "labeled",
      recipientName: "הדר לוי",
      recipientPhone: "0501313131",
      city: "תל אביב",
      street: "בן יהודה",
      house: "55",
      floor: "2",
      apartment: "6",
      lines: [{ product: insertedProducts[0], qty: 2 }],
      locationId: locA.id,
    });
    if (demo.created) {
      const [pick] = await db
        .insert(pickTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[4].id,
          pickerId: rotem.id,
          status: "completed",
          startedAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(pickTaskLines).values({
          pickTaskId: pick.id,
          orderLineId: line.id,
          productId: line.productId,
          locationId: locA.id,
          expectedQty: line.quantity,
          pickedQty: line.quantity,
          locationScanned: true,
          status: "picked",
        });
      }
      const [pack] = await db
        .insert(packTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[4].id,
          packerId: rotem.id,
          stationId: packStation1.id,
          status: "completed",
          startedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 3.5 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(packTaskLines).values({
          packTaskId: pack.id,
          orderLineId: line.id,
          productId: line.productId,
          expectedQty: line.quantity,
          scannedQty: line.quantity,
          status: "verified",
        });
      }
      await db.insert(parcels).values({
        orderId: demo.order.id,
        packTaskId: pack.id,
        carrierName: "SimulatedCarrier",
        tracking: "PS-SIM-SEEDLABEL1",
        labelUrl: `/api/pack/label/${demo.order.id}`,
        status: "labeled",
      });
    }
  }

  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-LABEL-2",
      type: "standard",
      status: "labeled",
      recipientName: "ספיר מזרחי",
      recipientPhone: "0521414141",
      city: "אשדוד",
      street: "רוגוזין",
      house: "11",
      lines: [
        { product: insertedProducts[3], qty: 1 },
        { product: insertedProducts[7], qty: 1 },
      ],
      locationId: locA.id,
    });
    if (demo.created) {
      const [pick] = await db
        .insert(pickTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[5].id,
          pickerId: rotem.id,
          status: "completed",
          startedAt: new Date(Date.now() - 8 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 7 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(pickTaskLines).values({
          pickTaskId: pick.id,
          orderLineId: line.id,
          productId: line.productId,
          locationId: locA.id,
          expectedQty: line.quantity,
          pickedQty: line.quantity,
          locationScanned: true,
          status: "picked",
        });
      }
      const [pack] = await db
        .insert(packTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[5].id,
          packerId: rotem.id,
          stationId: packStation1.id,
          status: "completed",
          startedAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 5.5 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(packTaskLines).values({
          packTaskId: pack.id,
          orderLineId: line.id,
          productId: line.productId,
          expectedQty: line.quantity,
          scannedQty: line.quantity,
          status: "verified",
        });
      }
      await db.insert(parcels).values({
        orderId: demo.order.id,
        packTaskId: pack.id,
        carrierName: "SimulatedCarrier",
        tracking: "PS-SIM-SEEDLABEL2",
        labelUrl: `/api/pack/label/${demo.order.id}`,
        status: "labeled",
      });
    }
  }

  // --- Handed to carrier (completed path) ---
  {
    const demo = await ensureDemoOrder({
      channelId: website.id,
      externalId: "SEED-SHIPPED-1",
      type: "standard",
      status: "handed_to_carrier",
      recipientName: "גיל אברהמי",
      recipientPhone: "0531515151",
      city: "מודיעין",
      street: "עמק דותן",
      house: "4",
      lines: [{ product: insertedProducts[1], qty: 1 }],
      locationId: locA.id,
    });
    if (demo.created) {
      const [pack] = await db
        .insert(packTasks)
        .values({
          orderId: demo.order.id,
          basketId: basketRows[0].id,
          packerId: rotem.id,
          stationId: packStation1.id,
          status: "completed",
          startedAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
          completedAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
        })
        .returning();
      for (const line of demo.lines) {
        await db.insert(packTaskLines).values({
          packTaskId: pack.id,
          orderLineId: line.id,
          productId: line.productId,
          expectedQty: line.quantity,
          scannedQty: line.quantity,
          status: "verified",
        });
      }
      await db.insert(parcels).values({
        orderId: demo.order.id,
        packTaskId: pack.id,
        carrierName: "SimulatedCarrier",
        tracking: "PS-SIM-SEEDSHIP1",
        labelUrl: `/api/pack/label/${demo.order.id}`,
        status: "handed_over",
        handoverAt: new Date(Date.now() - 20 * 60 * 60 * 1000),
      });
      await db.insert(inventoryTransactions).values({
        type: "ship",
        productId: demo.lines[0].productId,
        fromLocationId: locA.id,
        quantity: 1,
        userId: rotem.id,
        reason: "customer order",
        sourceType: "parcel",
        sourceId: demo.order.id,
        clientScanId: `seed-ship-${demo.order.externalId}`,
      });
    }
  }

  // Audit trail samples
  const auditSamples = [
    {
      userId: or.id,
      action: "order.create",
      entityType: "order",
      detail: "SEED-SAME-DAY-2 נוצרה עם קופון SHELLY10",
    },
    {
      userId: rotem.id,
      action: "pick.start",
      entityType: "pick_task",
      detail: "התחלת ליקוט SEED-PICKING-1 · BASKET-01",
    },
    {
      userId: rotem.id,
      action: "pick.complete",
      entityType: "pick_task",
      detail: "ליקוט הושלם · SEED-PACK-Q-1",
    },
    {
      userId: rotem.id,
      action: "pack.start",
      entityType: "pack_task",
      detail: "אריזה התחילה · SEED-PACKING-1",
    },
    {
      userId: rotem.id,
      action: "pack.complete",
      entityType: "pack_task",
      detail: "תווית PS-SIM-SEEDLABEL1",
    },
    {
      userId: ofir.id,
      action: "handover.scan",
      entityType: "parcel",
      detail: "נמסר לשליח · PS-SIM-SEEDSHIP1",
    },
    {
      userId: ofir.id,
      action: "ops.hold",
      entityType: "order",
      detail: "SEED-HOLD-1 הועבר להחזקה · חסר במדף",
    },
  ];
  for (const [i, sample] of auditSamples.entries()) {
    const key = `seed-audit-${i}-${sample.action}`;
    const existing = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.detail, `${sample.detail} · ${key}`))
      .limit(1);
    if (existing[0]) continue;
    await db.insert(auditEvents).values({
      userId: sample.userId,
      action: sample.action,
      entityType: sample.entityType,
      entityId: key,
      detail: `${sample.detail} · ${key}`,
      createdAt: new Date(Date.now() - (auditSamples.length - i) * 40 * 60 * 1000),
    });
  }

  // Scan latency samples for ops metrics
  const scanSamples = [
    { kind: "pick", ms: 420 },
    { kind: "pick", ms: 510 },
    { kind: "pick", ms: 380 },
    { kind: "pack", ms: 610 },
    { kind: "pack", ms: 540 },
    { kind: "pack", ms: 720 },
    { kind: "pick", ms: 450 },
    { kind: "pack", ms: 490 },
  ];
  for (const [i, sample] of scanSamples.entries()) {
    const clientScanId = `seed-metric-${sample.kind}-${i}`;
    const existing = await db
      .select()
      .from(scanEvents)
      .where(eq(scanEvents.clientScanId, clientScanId))
      .limit(1);
    if (existing[0]) continue;
    await db.insert(scanEvents).values({
      kind: sample.kind,
      clientScanId,
      durationMs: sample.ms,
      userId: rotem.id,
      entityId: "seed",
      createdAt: new Date(Date.now() - i * 12 * 60 * 1000),
    });
  }

  await applyGuards();
  const { ensureMvpDefaults } = await import("@/domain/mvp");
  await ensureMvpDefaults();
  const receivingRole = await ensureRole("receiving", ["receiving"]);
  const purchasingRole = await ensureRole("purchasing", ["purchasing"]);
  const developerRole = await ensureRole("developer", ["audit"]);
  const operationsRole = await ensureRole("operations", ["ops"]);
  const noa = await ensureUser("נועה · רכש", "noa@playsmart.local", "0500000021");
  const yael = await ensureUser("יעל · אריזה", "yael@playsmart.local", "0500000022");
  await removeUser("dana@playsmart.local", ofir.id);
  await setUserRoles(ofir.id, [operationsRole.id, opsRole.id, receivingRole.id]);
  await setUserRoles(noa.id, [purchasingRole.id]);
  await setUserRoles(yael.id, [packerRole.id]);
  await setUserRoles(ben.id, [developerRole.id]);
  await setUserRoles(ofir.id, [operationsRole.id, opsRole.id, receivingRole.id]);
  console.log(
    "Seed complete: catalog, locations, baskets, pipeline orders (pick/pack/handover/ops), audit, scan metrics.",
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

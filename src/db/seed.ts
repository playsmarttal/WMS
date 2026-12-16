import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { applyGuards } from "./guards";
import { getDb } from "./index";
import {
  baskets,
  boxSizes,
  channels,
  inventoryTransactions,
  locations,
  orderLines,
  orders,
  products,
  roles,
  stations,
  stockAllocations,
  userRoles,
  users,
} from "./schema";

config({ path: ".env.local" });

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
  if (existing[0]) {
    if (existing[0].name !== name) {
      await db
        .update(users)
        .set({ name, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id));
    }
    return { ...existing[0], name };
  }
  const [row] = await db.insert(users).values({ name, email, phone }).returning();
  return row;
}

async function setUserRoles(
  userId: string,
  roleIds: string[],
) {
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

async function ensureProduct(item: {
  sku: string;
  barcode: string;
  description: string;
  sizeClass: "small" | "large";
  consumerPrice: string;
  storePrice: string;
  recommendedAge: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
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
    .values({ ...item, firstReceivedAt: new Date(), giftEligible: true })
    .returning();
  return row;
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
  ]) {
    const found = await db
      .select()
      .from(boxSizes)
      .where(eq(boxSizes.name, box.name))
      .limit(1);
    if (!found[0]) await db.insert(boxSizes).values(box);
  }

  const stationExisting = await db
    .select()
    .from(stations)
    .where(eq(stations.name, "עמדת אריזה 1"))
    .limit(1);
  if (!stationExisting[0]) {
    await db.insert(stations).values({ name: "עמדת אריזה 1" });
  }

  const website = await ensureChannel("website");

  let loc = (
    await db
      .select()
      .from(locations)
      .where(eq(locations.row, "A"))
      .limit(1)
  )[0];
  if (!loc) {
    [loc] = await db
      .insert(locations)
      .values({ row: "A", column: "01", bin: "01", locationType: "pick" })
      .returning();
  }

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
  ];

  const insertedProducts = [];
  for (const item of catalog) {
    const product = await ensureProduct(item);
    insertedProducts.push(product);

    const already = await db
      .select()
      .from(inventoryTransactions)
      .where(eq(inventoryTransactions.clientScanId, `seed-open-${product.sku}`))
      .limit(1);
    if (!already[0]) {
      await db.insert(inventoryTransactions).values({
        type: "opening_balance",
        productId: product.id,
        toLocationId: loc.id,
        quantity: 20,
        reason: "opening balance",
        sourceType: "seed",
        sourceId: "seed-v1",
        clientScanId: `seed-open-${product.sku}`,
      });
    }
  }

  for (const code of ["BASKET-01", "BASKET-02", "BASKET-03"]) {
    const existing = await db
      .select()
      .from(baskets)
      .where(eq(baskets.barcode, code))
      .limit(1);
    if (!existing[0]) {
      await db.insert(baskets).values({ barcode: code });
    }
  }

  const demos = [
    {
      externalId: "SEED-SAME-DAY-1",
      type: "same_day" as const,
      recipientName: "נועה כהן",
      recipientPhone: "0521111111",
      city: "תל אביב",
      street: "דיזנגוף",
      house: "100",
      notes: "עטיפת מתנה" as string | null,
      lines: [
        { product: insertedProducts[0], qty: 1 },
        { product: insertedProducts[2], qty: 2 },
      ],
    },
    {
      externalId: "SEED-STD-1",
      type: "standard" as const,
      recipientName: "יוסי לוי",
      recipientPhone: "0532222222",
      city: "חיפה",
      street: "הרצל",
      house: "12",
      notes: null as string | null,
      lines: [{ product: insertedProducts[1], qty: 1 }],
    },
    {
      externalId: "SEED-STD-2",
      type: "standard" as const,
      recipientName: "מיכל אברהם",
      recipientPhone: "0543333333",
      city: "ירושלים",
      street: "יפו",
      house: "5",
      notes: null as string | null,
      lines: [
        { product: insertedProducts[0], qty: 1 },
        { product: insertedProducts[1], qty: 1 },
      ],
    },
  ];

  for (const demo of demos) {
    const found = await db
      .select()
      .from(orders)
      .where(eq(orders.externalId, demo.externalId))
      .limit(1);
    if (found[0]) continue;

    const [order] = await db
      .insert(orders)
      .values({
        channelId: website.id,
        externalId: demo.externalId,
        type: demo.type,
        status: "waiting_for_picking",
        priceTier: "consumer",
        notes: demo.notes,
        recipientName: demo.recipientName,
        recipientPhone: demo.recipientPhone,
        shipStreet: demo.street,
        shipHouseNumber: demo.house,
        shipCity: demo.city,
        shipPostalCode: "0000000",
      })
      .returning();

    for (const line of demo.lines) {
      const [ol] = await db
        .insert(orderLines)
        .values({
          orderId: order.id,
          productId: line.product.id,
          quantity: line.qty,
          type: "purchased",
          unitPrice: line.product.consumerPrice,
        })
        .returning();

      await db.insert(stockAllocations).values({
        orderLineId: ol.id,
        productId: line.product.id,
        locationId: loc.id,
        quantity: line.qty,
        status: "reserved",
      });
    }
  }

  await applyGuards();
  console.log("Seed complete: catalog, opening stock, baskets, demo orders.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

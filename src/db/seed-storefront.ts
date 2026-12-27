import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { getDb } from "./index";
import { inventoryTransactions, locations, products } from "./schema";
import { STOREFRONT_PRODUCTS } from "./storefront-catalog";

config({ path: ".env.local" });

async function ensurePickLocation() {
  const db = getDb();
  const existing = await db.select().from(locations).limit(1);
  if (existing[0]) {
    const pick = existing.find((row) => row.locationType === "pick") ?? existing[0];
    return pick;
  }
  const [row] = await db
    .insert(locations)
    .values({ row: "A", column: "01", bin: "01", locationType: "pick" })
    .returning();
  return row;
}

async function ensureProduct(item: (typeof STOREFRONT_PRODUCTS)[number]) {
  const db = getDb();
  const [existing] = await db.select().from(products).where(eq(products.sku, item.sku)).limit(1);
  if (existing) return existing;
  const [row] = await db
    .insert(products)
    .values({
      sku: item.sku,
      barcode: item.barcode,
      description: item.description,
      sizeClass: item.sizeClass,
      consumerPrice: item.consumerPrice,
      storePrice: item.storePrice,
      recommendedAge: item.recommendedAge,
      giftEligible: item.giftEligible,
      lengthCm: item.lengthCm,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      firstReceivedAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
    })
    .returning();
  return row;
}

async function ensureOpeningStock(productId: string, sku: string, locationId: string) {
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
    quantity: 40,
    reason: "opening balance",
    sourceType: "seed",
    sourceId: "seed-storefront",
    clientScanId: `seed-open-${sku}`,
  });
}

async function main() {
  const location = await ensurePickLocation();
  let added = 0;
  for (const item of STOREFRONT_PRODUCTS) {
    const before = await getDb().select().from(products).where(eq(products.sku, item.sku)).limit(1);
    const product = await ensureProduct(item);
    if (!before[0]) added += 1;
    await ensureOpeningStock(product.id, product.sku, location.id);
  }
  const count = (await getDb().select().from(products)).length;
  console.log(`Storefront catalog ready: ${count} products (${added} added).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

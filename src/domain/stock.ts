import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  inventoryTransactions,
  locations,
  products,
  stockAllocations,
} from "@/db/schema";

type BalanceRow = { product_id: string; on_hand: number };
type LocRow = {
  location_id: string;
  location_type: string;
  row: string;
  column: string;
  bin: string;
  on_hand: number;
};

async function queryRows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const db = getDb();
  const result = await db.execute(query);
  if (Array.isArray(result)) return result as T[];
  const withRows = result as unknown as { rows?: T[] };
  return withRows.rows ?? [];
}

/** Product on-hand from ledger: +to −from (HIS-2 / R9). */
export async function listStockOnHand() {
  const db = getDb();
  const rows = await db
    .select({
      productId: products.id,
      sku: products.sku,
      barcode: products.barcode,
      description: products.description,
      recommendedAge: products.recommendedAge,
      giftEligible: products.giftEligible,
      consumerPrice: products.consumerPrice,
      storePrice: products.storePrice,
      firstReceivedAt: products.firstReceivedAt,
      sizeClass: products.sizeClass,
    })
    .from(products)
    .orderBy(asc(products.sku));

  const balances = await queryRows<BalanceRow>(sql`
    select product_id,
      (
        coalesce(sum(case when to_location_id is not null then quantity else 0 end), 0)
        - coalesce(sum(case when from_location_id is not null then quantity else 0 end), 0)
      )::int as on_hand
    from inventory_transactions
    group by product_id
  `);

  const reserved = await db
    .select({
      productId: stockAllocations.productId,
      qty: sql<number>`coalesce(sum(${stockAllocations.quantity}), 0)::int`,
    })
    .from(stockAllocations)
    .where(eq(stockAllocations.status, "reserved"))
    .groupBy(stockAllocations.productId);

  const onHandMap = new Map(balances.map((b) => [b.product_id, Number(b.on_hand)]));
  const reservedMap = new Map(reserved.map((r) => [r.productId, Number(r.qty)]));
  const pickFaces = await queryRows<{
    product_id: string;
    row: string;
    column: string;
    bin: string;
  }>(sql`
    with loc_bal as (
      select product_id, location_id, sum(delta)::int as on_hand
      from (
        select product_id, to_location_id as location_id, quantity as delta
        from inventory_transactions
        where to_location_id is not null
        union all
        select product_id, from_location_id as location_id, -quantity as delta
        from inventory_transactions
        where from_location_id is not null
      ) x
      where location_id is not null
      group by product_id, location_id
    )
    select distinct on (loc_bal.product_id)
      loc_bal.product_id, l.row, l.column, l.bin
    from loc_bal
    join locations l on l.id = loc_bal.location_id
    where loc_bal.on_hand > 0
    order by loc_bal.product_id,
      case when l.location_type = 'pick' then 0 else 1 end,
      l.row, l.column, l.bin
  `);
  const locationMap = new Map(
    pickFaces.map((row) => [row.product_id, `${row.row}-${row.column}-${row.bin}`]),
  );
  const now = Date.now();

  return rows.map((p) => {
    const onHand = onHandMap.get(p.productId) ?? 0;
    const res = reservedMap.get(p.productId) ?? 0;
    return {
      ...p,
      onHand,
      reserved: res,
      available: onHand - res,
      pickLocation: locationMap.get(p.productId) ?? null,
      stockAgeDays: p.firstReceivedAt
        ? Math.floor((now - p.firstReceivedAt.getTime()) / 86_400_000)
        : null,
    };
  });
}

export async function availableQty(productId: string) {
  const all = await listStockOnHand();
  return all.find((p) => p.productId === productId)?.available ?? 0;
}

export async function moveStock(input: {
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  userId?: string;
  clientScanId: string;
  reason?: string;
}) {
  if (input.quantity <= 0) throw new Error("Quantity must be positive");
  const db = getDb();
  const [from] = await db
    .select()
    .from(locations)
    .where(eq(locations.id, input.fromLocationId))
    .limit(1);
  const [to] = await db
    .select()
    .from(locations)
    .where(eq(locations.id, input.toLocationId))
    .limit(1);
  if (!from || !to) throw new Error("Location not found");

  await db.insert(inventoryTransactions).values({
    type: "move",
    productId: input.productId,
    fromLocationId: input.fromLocationId,
    toLocationId: input.toLocationId,
    quantity: input.quantity,
    userId: input.userId,
    reason: input.reason ?? "relocate",
    sourceType: "stock_move",
    sourceId: input.clientScanId,
    clientScanId: input.clientScanId,
  });

  return { ok: true };
}

/** Locations with positive free stock for a product — pick face first (ORD-11). */
export async function locationsWithStock(productId: string) {
  const rows = await queryRows<LocRow>(sql`
    with loc_bal as (
      select location_id, sum(delta)::int as on_hand
      from (
        select to_location_id as location_id, quantity as delta
        from inventory_transactions
        where product_id = ${productId} and to_location_id is not null
        union all
        select from_location_id as location_id, -quantity as delta
        from inventory_transactions
        where product_id = ${productId} and from_location_id is not null
      ) x
      where location_id is not null
      group by location_id
    ),
    reserved as (
      select location_id, coalesce(sum(quantity),0)::int as qty
      from stock_allocations
      where product_id = ${productId} and status = 'reserved'
      group by location_id
    )
    select l.id as location_id, l.location_type, l.row, l.column, l.bin,
      (loc_bal.on_hand - coalesce(reserved.qty, 0))::int as on_hand
    from loc_bal
    join locations l on l.id = loc_bal.location_id
    left join reserved on reserved.location_id = l.id
    where (loc_bal.on_hand - coalesce(reserved.qty, 0)) > 0
    order by
      case when l.location_type = 'pick' then 0 else 1 end,
      l.row, l.column, l.bin
  `);
  return rows;
}

import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { productLeadTimes, products, purchaseOrderDates, purchaseOrders } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { averageLeadDays, expectedOn, usualLeadDays, type LeadTime, type OpenPurchase } from "@/domain/supply";
import { he } from "@/i18n/he";

async function rowsOf<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await getDb().execute(query)) as unknown as T[];
}

const day = (at: ReturnType<typeof sql>) => sql`to_char(${at} at time zone 'Asia/Jerusalem', 'YYYY-MM-DD')`;

/** Delivery times of every product, and every purchase order that is still on its way. */
export async function loadSupply(): Promise<{ leadTimes: LeadTime[]; open: OpenPurchase[] }> {
  const [items, waits, open] = await Promise.all([
    rowsOf<{ id: string; sku: string; description: string; days: number | null }>(sql`
      select p.id, p.sku, p.description, t.days
      from products p left join product_lead_times t on t.product_id = p.id
      order by p.sku
    `),
    // Up to a year back. Partial deliveries count once, from the first one.
    rowsOf<{ product_id: string; days: number }>(sql`
      select l.product_id,
        ((min(rc.received_at) at time zone 'Asia/Jerusalem')::date - (p.created_at at time zone 'Asia/Jerusalem')::date)::int as days
      from purchase_orders p
      join purchase_order_lines l on l.purchase_order_id = p.id
      join receipts rc on rc.purchase_order_id = p.id and rc.status = 'posted' and rc.received_at is not null
      join receipt_lines rl on rl.receipt_id = rc.id and rl.product_id = l.product_id and rl.received_qty > 0
      where p.created_at > now() - interval '1 year'
      group by p.id, l.product_id
    `),
    rowsOf<{
      id: string;
      product_id: string;
      supplier: string;
      quantity: number;
      ordered_on: string;
      expected_on: string | null;
    }>(sql`
      select p.id, l.product_id, s.name as supplier, ${day(sql`p.created_at`)} as ordered_on,
        to_char(d.expected_on, 'YYYY-MM-DD') as expected_on,
        greatest(sum(l.quantity) - coalesce((
          select sum(rl.received_qty) from receipts rc join receipt_lines rl on rl.receipt_id = rc.id
          where rc.purchase_order_id = p.id and rc.status = 'posted' and rl.product_id = l.product_id
        ), 0), 0)::int as quantity
      from purchase_orders p
      join purchase_order_lines l on l.purchase_order_id = p.id
      join suppliers s on s.id = p.supplier_id
      left join purchase_order_dates d on d.purchase_order_id = p.id
      where p.status in ('sent', 'partly_received')
      group by p.id, l.product_id, s.name, d.expected_on
    `),
  ]);
  const waitsOf = new Map<string, number[]>();
  // An order received the day it was entered was written down on arrival. It says nothing about the wait.
  for (const row of waits.filter((wait) => wait.days > 0)) waitsOf.set(row.product_id, [...(waitsOf.get(row.product_id) ?? []), Number(row.days)]);
  const leadTimes = items.map((row): LeadTime => {
    const days = waitsOf.get(row.id) ?? [];
    return {
      productId: row.id,
      sku: row.sku,
      description: row.description,
      averageDays: averageLeadDays(days),
      deliveries: days.length,
      manualDays: row.days,
    };
  });
  const byProduct = new Map(leadTimes.map((row) => [row.productId, row]));
  return {
    leadTimes,
    open: open
      .filter((row) => row.quantity > 0)
      .map((row) => ({
        id: row.id,
        productId: row.product_id,
        sku: byProduct.get(row.product_id)?.sku ?? "",
        description: byProduct.get(row.product_id)?.description ?? "",
        supplier: row.supplier,
        quantity: Number(row.quantity),
        orderedOn: row.ordered_on,
        expectedOn: expectedOn(row.ordered_on, row.expected_on, usualLeadDays(byProduct.get(row.product_id))),
        manual: row.expected_on !== null,
      }))
      .sort((a, b) => a.expectedOn.localeCompare(b.expectedOn)),
  };
}

/** Null goes back to the measured average. */
export async function saveLeadTime(productId: string, days: number | null, actorId: string) {
  const db = getDb();
  const [product] = await db.select({ sku: products.sku }).from(products).where(eq(products.id, productId)).limit(1);
  if (!product) throw new Error(he.supply.noProduct);
  if (days === null) {
    await db.delete(productLeadTimes).where(eq(productLeadTimes.productId, productId));
  } else {
    const values = { days, updatedBy: actorId, updatedAt: new Date() };
    await db
      .insert(productLeadTimes)
      .values({ productId, ...values })
      .onConflictDoUpdate({ target: productLeadTimes.productId, set: values });
  }
  await recordAudit({
    userId: actorId,
    action: "lead_time_saved",
    entityType: "product",
    entityId: productId,
    detail: `${product.sku} · ${days ?? he.supply.auto}`,
  });
}

/** Null goes back to the date worked out from the delivery time. */
export async function saveExpectedDate(purchaseOrderId: string, date: string | null, actorId: string) {
  const db = getDb();
  const [order] = await db
    .select({ status: purchaseOrders.status })
    .from(purchaseOrders)
    .where(eq(purchaseOrders.id, purchaseOrderId))
    .limit(1);
  if (!order || !["sent", "partly_received"].includes(order.status)) throw new Error(he.supply.notOpen);
  if (date === null) {
    await db.delete(purchaseOrderDates).where(eq(purchaseOrderDates.purchaseOrderId, purchaseOrderId));
  } else {
    const values = { expectedOn: date, updatedBy: actorId, updatedAt: new Date() };
    await db
      .insert(purchaseOrderDates)
      .values({ purchaseOrderId, ...values })
      .onConflictDoUpdate({ target: purchaseOrderDates.purchaseOrderId, set: values });
  }
  await recordAudit({
    userId: actorId,
    action: "expected_date_saved",
    entityType: "purchase_order",
    entityId: purchaseOrderId,
    detail: date ?? he.supply.auto,
  });
}

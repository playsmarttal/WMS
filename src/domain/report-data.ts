import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { buildReport, firstDayNeeded, paceStart, type Report } from "@/domain/report";
import { listStockOnHand } from "@/domain/stock";
import type { Period } from "@/lib/period";
import { warehouseDay } from "@/lib/warehouse-time";

async function rowsOf<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await getDb().execute(query)) as unknown as T[];
}

const orderDay = sql`to_char(o.created_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD')`;
/** Cancelled and returned orders are not sales, the same as in the commission rules. */
const isSale = sql`o.status <> 'cancelled' and not exists (select 1 from returns r where r.order_id = o.id)`;

export async function loadReport(period: Period, now = new Date()): Promise<Report> {
  const today = warehouseDay(now);
  const from = firstDayNeeded(period);
  const [orders, lines, open, recent, first, coupons, products] = await Promise.all([
    rowsOf<{ id: string; day: string; code: string | null; discount: string | null }>(sql`
      select o.id, ${orderDay} as day, o.coupon_code_snapshot as code, o.discount_amount as discount
      from orders o
      where ${isSale} and ${orderDay} between ${from} and ${period.to}
    `),
    rowsOf<{ order_id: string; product_id: string; quantity: number; amount: string }>(sql`
      select l.order_id, l.product_id, l.quantity, l.unit_price * l.quantity - l.line_discount as amount
      from order_lines l join orders o on o.id = l.order_id
      where l.type <> 'gift' and ${isSale} and ${orderDay} between ${from} and ${period.to}
    `),
    rowsOf<{ status: string; created_at: string | Date }>(sql`
      select status, created_at from orders
      where status not in ('handed_to_carrier', 'handed_over', 'cancelled')
    `),
    rowsOf<{ product_id: string; units: number }>(sql`
      select l.product_id, sum(l.quantity)::int as units
      from order_lines l join orders o on o.id = l.order_id
      where o.status <> 'cancelled' and ${orderDay} between ${paceStart(today)} and ${today}
      group by 1
    `),
    rowsOf<{ day: string | null }>(sql`select min(${orderDay}) as day from orders o`),
    rowsOf<{ code: string; influencer: string | null; commission: string | null }>(sql`
      select c.code, i.name as influencer, i.commission_value as commission
      from coupons c left join influencers i on i.id = c.influencer_id
    `),
    listStockOnHand(),
  ]);

  return buildReport({
    today,
    period,
    now,
    orders: orders.map((row) => ({ ...row, discount: Number(row.discount ?? 0) })),
    lines: lines.map((row) => ({
      orderId: row.order_id,
      productId: row.product_id,
      quantity: Number(row.quantity),
      amount: Number(row.amount),
    })),
    openOrders: open.map((row) => ({ status: row.status, createdAt: new Date(row.created_at) })),
    recentUnits: new Map(recent.map((row) => [row.product_id, Number(row.units)])),
    products: products.map(({ productId, sku, description, onHand, available, stockAgeDays }) => ({
      productId,
      sku,
      description,
      onHand,
      available,
      stockAgeDays,
    })),
    coupons: coupons.map((row) => ({
      code: row.code,
      influencer: row.influencer,
      commissionPct: Number(row.commission ?? 0),
    })),
    firstOrderDay: first[0]?.day ?? null,
  });
}

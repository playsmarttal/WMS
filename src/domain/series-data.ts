import { sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import type { Period } from "@/lib/period";
import { buildSeries, type Series } from "@/lib/series";

export type SeriesRow = { key: string } & Record<string, unknown>;

/** The hour of the day for a single day, otherwise the day, in warehouse time. */
export const seriesKey = (at: SQL, period: Period) =>
  sql`to_char(${at} at time zone 'Asia/Jerusalem', ${sql.raw(period.from === period.to ? "'HH24'" : "'YYYY-MM-DD'")})`;

/** Compared as moments, so the database can use an index on the time. */
export const inPeriod = (at: SQL, period: Period) => sql`
  ${at} >= (${period.from}::date)::timestamp at time zone 'Asia/Jerusalem'
  and ${at} < (${period.to}::date + 1)::timestamp at time zone 'Asia/Jerusalem'`;

/** Net sales, orders and units, by the same rules as the sales report. For one product, only its share. */
export async function salesSeries(period: Period, productId?: string): Promise<Series> {
  const at = sql`o.created_at`;
  const rows = (await getDb().execute(sql`
    with lines as (
      select order_id, product_id, quantity, unit_price * quantity - line_discount as amount
      from order_lines where type <> 'gift'
    ), gross as (
      select order_id, sum(amount) as total from lines group by 1
    )
    select ${seriesKey(at, period)} as key,
      count(distinct o.id)::int as orders,
      sum(l.quantity)::int as units,
      sum(case when g.total > 0
        then l.amount * greatest(g.total - coalesce(o.discount_amount, 0), 0) / g.total else 0 end)::float8 as revenue
    from orders o
    join gross g on g.order_id = o.id
    join lines l on l.order_id = o.id
    where o.status <> 'cancelled' and not exists (select 1 from returns r where r.order_id = o.id)
      and ${inPeriod(at, period)}
      ${productId ? sql`and l.product_id = ${productId}` : sql``}
    group by 1
  `)) as unknown as SeriesRow[];
  return buildSeries(period, ["revenue", "orders", "units"], rows);
}

/** Orders that got a label or left the warehouse, as counted on the operations screen. */
export async function completedSeries(period: Period): Promise<Series> {
  const at = sql`h.created_at`;
  const rows = (await getDb().execute(sql`
    select ${seriesKey(at, period)} as key, count(*)::int as count
    from order_status_history h
    where h.status in ('labeled', 'handed_over', 'handed_to_carrier') and ${inPeriod(at, period)}
    group by 1
  `)) as unknown as SeriesRow[];
  return buildSeries(period, ["count"], rows);
}

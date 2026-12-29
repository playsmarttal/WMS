import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { STOREFRONT_BY_SKU } from "@/db/storefront-catalog";
import type { BiView } from "@/domain/bi-views";
import { addDays, learnSeasons, MIN_HISTORY_WEEKS, weeksOfHistory } from "@/domain/forecast";
import { realSales, stockForecast, warehouseToday, type ForecastSource } from "@/domain/forecast-data";
import { SAMPLE_COUPONS, sampleOrders } from "@/domain/insights-sample";
import {
  buildInsights,
  countEmptyDays,
  type CouponOwner,
  type InsightInput,
  type SaleLine,
  type SaleOrder,
  type SalesInsights,
} from "@/domain/sales-insights";

export type InsightsAnswer = {
  source: ForecastSource;
  view: BiView;
  historyWeeks: number;
  neededWeeks: number;
  insights: SalesInsights | null;
  /** Products to order now and soon. Management only. */
  stock: { now: number; soon: number } | null;
};

async function rowsOf<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await getDb().execute(query)) as unknown as T[];
}

const dayOf = (column: ReturnType<typeof sql>) =>
  sql`to_char(${column} at time zone 'Asia/Jerusalem', 'YYYY-MM-DD')`;

async function catalogue() {
  const rows = await rowsOf<{ id: string; sku: string; description: string; consumer_price: string }>(
    sql`select id, sku, description, consumer_price from products order by sku`,
  );
  return rows.map((row) => ({
    productId: row.id,
    sku: row.sku,
    description: row.description,
    consumerPrice: Number(row.consumer_price),
    // Only the shop catalogue has categories; other products have none.
    category: STOREFRONT_BY_SKU.get(row.sku)?.category ?? null,
  }));
}

/** Cancelled and returned orders are left out, the same as in the commission report. */
async function realOrders(from: string) {
  const [orderRows, lineRows, couponRows] = await Promise.all([
    rowsOf<{
      id: string;
      day: string;
      code: string | null;
      discount: string | null;
      channel: string;
      store: boolean;
      first_order: boolean;
    }>(sql`
      with placed as (
        select o.*,
          -- Only whether it is a first order leaves the database, not who ordered.
          row_number() over (
            partition by coalesce(nullif(regexp_replace(o.recipient_phone, '\\D', '', 'g'), ''), o.id::text)
            order by o.created_at, o.id
          ) = 1 as first_order
        from orders o
        where o.status <> 'cancelled'
      )
      select p.id, ${dayOf(sql`p.created_at`)} as day, p.coupon_code_snapshot as code,
        p.discount_amount as discount, c.name as channel, p.price_tier = 'store' as store, p.first_order
      from placed p
      join channels c on c.id = p.channel_id
      where ${dayOf(sql`p.created_at`)} >= ${from}
        and not exists (select 1 from returns r where r.order_id = p.id)
    `),
    rowsOf<{ order_id: string; product_id: string; quantity: number; price: string; line_discount: string }>(sql`
      select l.order_id, l.product_id, l.quantity, l.unit_price as price, l.line_discount
      from order_lines l
      join orders o on o.id = l.order_id
      where l.type <> 'gift' and l.quantity > 0 and ${dayOf(sql`o.created_at`)} >= ${from}
    `),
    rowsOf<{ code: string; influencer: string | null; commission: string | null }>(sql`
      select c.code, i.name as influencer, i.commission_value as commission
      from coupons c left join influencers i on i.id = c.influencer_id
    `),
  ]);
  return {
    orders: orderRows.map(
      (row): SaleOrder => ({
        id: row.id,
        day: row.day,
        code: row.code,
        discount: Number(row.discount ?? 0),
        channel: row.channel,
        store: row.store,
        firstOrder: row.first_order,
      }),
    ),
    lines: lineRows.map(
      (row): SaleLine => ({
        orderId: row.order_id,
        productId: row.product_id,
        quantity: row.quantity,
        unitPrice: Number(row.price) - Number(row.line_discount) / row.quantity,
      }),
    ),
    coupons: couponRows.map(
      (row): CouponOwner => ({
        code: row.code,
        influencer: row.influencer,
        commissionPct: Number(row.commission ?? 0),
      }),
    ),
  };
}

async function realEmptyDays(from: string, days: number) {
  const rows = await rowsOf<{ product_id: string; day: string; change: number }>(sql`
    select product_id, ${dayOf(sql`created_at`)} as day,
      sum(case when to_location_id is not null then quantity else 0 end
        - case when from_location_id is not null then quantity else 0 end)::int as change
    from inventory_transactions
    group by 1, 2
  `);
  const moves = new Map<string, Array<{ day: string; change: number }>>();
  for (const row of rows) {
    const list = moves.get(row.product_id) ?? [];
    list.push({ day: row.day, change: Number(row.change) });
    moves.set(row.product_id, list);
  }
  const previousFrom = addDays(from, -days);
  return new Map(
    [...moves].map(([productId, list]) => {
      // Before the first movement the product was not stocked yet, which is not a shortage.
      const first = list.reduce((day, move) => (move.day < day ? move.day : day), "9999");
      const known = (start: string) => (first <= start ? countEmptyDays(list, start, days) : 0);
      return [productId, { now: known(from), before: known(previousFrom) }];
    }),
  );
}

export async function salesInsights(input: {
  source: ForecastSource;
  view: BiView;
  days: number;
  today?: string;
}): Promise<InsightsAnswer> {
  const { source, view, days } = input;
  const today = input.today ?? warehouseToday();
  const from = addDays(today, -days);
  const previousFrom = addDays(from, -days);
  const products = await catalogue();

  let data: Pick<InsightInput, "orders" | "lines" | "coupons" | "emptyDays" | "firstSold">;
  let history: Awaited<ReturnType<typeof realSales>>;
  if (source === "sample") {
    const sample = sampleOrders(products, today, days);
    history = sample.history;
    data = { ...sample, coupons: SAMPLE_COUPONS };
  } else {
    const [orders, sales, emptyDays] = await Promise.all([
      realOrders(previousFrom),
      realSales(),
      realEmptyDays(from, days),
    ]);
    history = sales;
    const firstSold = new Map<string, string>();
    for (const sale of sales) {
      const known = firstSold.get(sale.productId);
      if (!known || sale.day < known) firstSold.set(sale.productId, sale.day);
    }
    data = { ...orders, emptyDays, firstSold };
  }

  const firstDay = history.reduce<string | null>(
    (first, sale) => (first === null || sale.day < first ? sale.day : first),
    null,
  );
  const historyWeeks = weeksOfHistory(firstDay, today);
  const answer = { source, view, historyWeeks, neededWeeks: MIN_HISTORY_WEEKS };
  if (historyWeeks < MIN_HISTORY_WEEKS) return { ...answer, insights: null, stock: null };

  const insights = buildInsights({
    today,
    days,
    products: products.map(({ productId, sku, description, category }) => ({ productId, sku, description, category })),
    ...data,
    lifts: learnSeasons(history, today),
    comparable: firstDay !== null && firstDay <= previousFrom,
  });
  // Commission is not the sales team's business.
  if (view === "sales") insights.influencers = [];

  let stock: InsightsAnswer["stock"] = null;
  if (view === "management") {
    const { forecast } = await stockForecast({ source, leadDays: 14, coverDays: 28, today });
    const count = (state: string) => forecast?.rows.filter((row) => row.state === state).length ?? 0;
    stock = { now: count("now"), soon: count("soon") };
  }
  return { ...answer, insights, stock };
}

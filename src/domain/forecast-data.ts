import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  buildForecast,
  HISTORY_WEEKS,
  MIN_HISTORY_WEEKS,
  weeksOfHistory,
  type DailySale,
  type ForecastProduct,
  type ForecastResult,
} from "@/domain/forecast";
import { sampleSales } from "@/domain/forecast-sample";
import { listStockOnHand } from "@/domain/stock";

export type ForecastSource = "real" | "sample";
export type ForecastAnswer = {
  source: ForecastSource;
  historyWeeks: number;
  neededWeeks: number;
  /** Null when there is too little sales history. */
  forecast: ForecastResult | null;
};

async function rowsOf<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await getDb().execute(query)) as unknown as T[];
}

export function warehouseToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Every line that takes stock counts, gifts included. Cancelled orders do not. */
export async function realSales(): Promise<DailySale[]> {
  const rows = await rowsOf<{ product_id: string; day: string; quantity: number }>(sql`
    select l.product_id,
      to_char(o.created_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD') as day,
      sum(l.quantity)::int as quantity
    from order_lines l
    join orders o on o.id = l.order_id
    where o.status <> 'cancelled'
      and o.created_at > now() - make_interval(days => ${HISTORY_WEEKS * 7 + 1})
    group by 1, 2
  `);
  return rows.map((row) => ({ productId: row.product_id, day: row.day, quantity: Number(row.quantity) }));
}

async function forecastProducts(): Promise<ForecastProduct[]> {
  const [stock, incoming, waiting] = await Promise.all([
    listStockOnHand(),
    rowsOf<{ product_id: string; quantity: number }>(sql`
      select l.product_id, sum(greatest(l.quantity - coalesce(r.received, 0), 0))::int as quantity
      from (
        select p.id, pl.product_id, sum(pl.quantity) as quantity
        from purchase_orders p
        join purchase_order_lines pl on pl.purchase_order_id = p.id
        where p.status in ('sent', 'partly_received')
        group by 1, 2
      ) l
      left join (
        select rc.purchase_order_id, rl.product_id, sum(rl.received_qty) as received
        from receipts rc
        join receipt_lines rl on rl.receipt_id = rc.id
        where rc.status = 'posted'
        group by 1, 2
      ) r on r.purchase_order_id = l.id and r.product_id = l.product_id
      group by 1
    `),
    // Orders waiting for stock have promised units that no shelf holds yet.
    rowsOf<{ product_id: string; quantity: number }>(sql`
      select l.product_id, sum(greatest(l.quantity - coalesce(a.reserved, 0), 0))::int as quantity
      from order_lines l
      join orders o on o.id = l.order_id and o.status = 'awaiting_stock'
      left join (
        select order_line_id, sum(quantity) as reserved
        from stock_allocations
        where status = 'reserved'
        group by 1
      ) a on a.order_line_id = l.id
      group by 1
    `),
  ]);
  const incomingBy = new Map(incoming.map((row) => [row.product_id, Number(row.quantity)]));
  const waitingBy = new Map(waiting.map((row) => [row.product_id, Number(row.quantity)]));
  return stock.map((row) => ({
    productId: row.productId,
    sku: row.sku,
    description: row.description,
    available: row.available - (waitingBy.get(row.productId) ?? 0),
    incoming: incomingBy.get(row.productId) ?? 0,
  }));
}

export async function stockForecast(input: {
  source: ForecastSource;
  leadDays: number;
  coverDays: number;
  today?: string;
}): Promise<ForecastAnswer> {
  const today = input.today ?? warehouseToday();
  const [products, real] = await Promise.all([
    forecastProducts(),
    input.source === "real" ? realSales() : Promise.resolve([]),
  ]);
  const sales = input.source === "sample" ? sampleSales(products, today) : real;
  const firstDay = sales.reduce<string | null>(
    (first, sale) => (first === null || sale.day < first ? sale.day : first),
    null,
  );
  const historyWeeks = weeksOfHistory(firstDay, today);
  const ready = historyWeeks >= MIN_HISTORY_WEEKS;
  return {
    source: input.source,
    historyWeeks,
    neededWeeks: MIN_HISTORY_WEEKS,
    forecast: ready
      ? buildForecast(products, sales, { today, leadDays: input.leadDays, coverDays: input.coverDays })
      : null,
  };
}

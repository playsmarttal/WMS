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
import { purchaseAdvice, usualLeadDays, type OpenPurchase, type PurchaseAdvice } from "@/domain/supply";
import { loadSupply } from "@/domain/supply-data";
import { listStockOnHand } from "@/domain/stock";

export type ForecastSource = "real" | "sample";
export type ForecastAnswer = {
  source: ForecastSource;
  historyWeeks: number;
  neededWeeks: number;
  /** Null when there is too little sales history. */
  forecast: ForecastResult | null;
  /** Open purchase orders by product, and what the forecast says about them. */
  purchases: Record<string, PurchaseAdvice & { open: OpenPurchase[] }>;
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

async function forecastProducts(supply: Awaited<ReturnType<typeof loadSupply>>): Promise<ForecastProduct[]> {
  const [stock, waiting] = await Promise.all([
    listStockOnHand(),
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
  const leadBy = new Map(supply.leadTimes.map((row) => [row.productId, usualLeadDays(row) ?? undefined]));
  const incomingBy = new Map<string, number>();
  for (const order of supply.open) incomingBy.set(order.productId, (incomingBy.get(order.productId) ?? 0) + order.quantity);
  const waitingBy = new Map(waiting.map((row) => [row.product_id, Number(row.quantity)]));
  return stock.map((row) => ({
    productId: row.productId,
    sku: row.sku,
    description: row.description,
    available: row.available - (waitingBy.get(row.productId) ?? 0),
    incoming: incomingBy.get(row.productId) ?? 0,
    leadDays: leadBy.get(row.productId),
  }));
}

export async function stockForecast(input: {
  source: ForecastSource;
  leadDays: number;
  coverDays: number;
  today?: string;
}): Promise<ForecastAnswer> {
  const today = input.today ?? warehouseToday();
  const supply = await loadSupply();
  const [products, real] = await Promise.all([
    forecastProducts(supply),
    input.source === "real" ? realSales() : Promise.resolve([]),
  ]);
  const sales = input.source === "sample" ? sampleSales(products, today) : real;
  const firstDay = sales.reduce<string | null>(
    (first, sale) => (first === null || sale.day < first ? sale.day : first),
    null,
  );
  const historyWeeks = weeksOfHistory(firstDay, today);
  const ready = historyWeeks >= MIN_HISTORY_WEEKS;
  const forecast = ready
    ? buildForecast(products, sales, { today, leadDays: input.leadDays, coverDays: input.coverDays })
    : null;
  return {
    source: input.source,
    historyWeeks,
    neededWeeks: MIN_HISTORY_WEEKS,
    forecast,
    purchases: Object.fromEntries(
      (forecast?.rows ?? []).flatMap((row) => {
        const open = supply.open.filter((order) => order.productId === row.productId);
        return open.length > 0 ? [[row.productId, { open, ...purchaseAdvice(row, open, today) }]] : [];
      }),
    ),
  };
}

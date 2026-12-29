/** The numbers behind the reports screen. Pure functions, no database. */
import { addDays } from "@/domain/forecast";
import { bucketDays, periodDays, previousPeriod, type DayBucket, type Period } from "@/lib/period";

/** Open orders in the order they move through the warehouse; the stuck ones come first. */
export const OPEN_STAGES = [
  "on_hold",
  "awaiting_stock",
  "new",
  "waiting_for_picking",
  "in_picking",
  "waiting_for_packing",
  "in_packing",
  "labeled",
] as const;
export type OpenStage = (typeof OPEN_STAGES)[number];

export const LATE_HOURS = 24;
/** Sales pace for the "running out" list. */
export const PACE_DAYS = 28;
export const LOW_STOCK_DAYS = 14;

export type ReportOrder = { id: string; day: string; code: string | null; discount: number };
/** `amount` is after the line discount and before the order discount. */
export type ReportLine = { orderId: string; productId: string; quantity: number; amount: number };
export type ReportProduct = {
  productId: string;
  sku: string;
  description: string;
  onHand: number;
  available: number;
  stockAgeDays: number | null;
};
export type ReportCoupon = { code: string; influencer: string | null; commissionPct: number };

export type ReportInput = {
  today: string;
  period: Period;
  now: Date;
  /** Orders that count as sales: not cancelled and not returned. */
  orders: ReportOrder[];
  lines: ReportLine[];
  openOrders: Array<{ status: string; createdAt: Date }>;
  /** Units that left the shelf in the last PACE_DAYS days, gifts included. */
  recentUnits: Map<string, number>;
  products: ReportProduct[];
  coupons: ReportCoupon[];
  firstOrderDay: string | null;
};

export type StageCount = { status: OpenStage; count: number; late: number; oldestHours: number };
export type ProductSales = { productId: string; sku: string; description: string; units: number; revenue: number };
export type LowStock = ReportProduct & { weeklyUnits: number; daysLeft: number };
export type InfluencerSales = {
  name: string;
  known: boolean;
  orders: number;
  revenue: number;
  discount: number;
  commission: number;
};
export type Totals = { revenue: number; orders: number; units: number; averageOrder: number };

export type Report = {
  period: Period;
  stages: StageCount[];
  totals: Totals;
  /** Null when the system has no orders that old. */
  previous: Totals | null;
  sales: DayBucket[];
  bestSellers: ProductSales[];
  lowStock: LowStock[];
  idleStock: ReportProduct[];
  influencers: InfluencerSales[];
};

const within = (day: string, period: Period) => day >= period.from && day <= period.to;

export function buildReport(input: ReportInput): Report {
  const linesByOrder = new Map<string, ReportLine[]>();
  for (const line of input.lines) {
    const list = linesByOrder.get(line.orderId);
    if (list) list.push(line);
    else linesByOrder.set(line.orderId, [line]);
  }
  const priced = input.orders.map((order) => {
    const lines = linesByOrder.get(order.id) ?? [];
    const gross = lines.reduce((sum, line) => sum + line.amount, 0);
    return {
      order,
      lines,
      gross,
      // The order discount is taken off once, however many lines there are.
      net: Math.max(0, gross - order.discount),
      units: lines.reduce((sum, line) => sum + line.quantity, 0),
    };
  });
  const totalsOf = (rows: typeof priced): Totals => {
    const revenue = rows.reduce((sum, row) => sum + row.net, 0);
    return {
      revenue,
      orders: rows.length,
      units: rows.reduce((sum, row) => sum + row.units, 0),
      averageOrder: rows.length ? revenue / rows.length : 0,
    };
  };

  const current = priced.filter((row) => within(row.order.day, input.period));
  const before = previousPeriod(input.period);
  const comparable = input.firstOrderDay !== null && input.firstOrderDay <= before.from;

  const byDay = new Map<string, number>();
  for (const row of current) byDay.set(row.order.day, (byDay.get(row.order.day) ?? 0) + row.net);

  const productById = new Map(input.products.map((product) => [product.productId, product]));
  const sold = new Map<string, ProductSales>();
  for (const { lines, gross, net } of current) {
    for (const line of lines) {
      const product = productById.get(line.productId);
      if (!product) continue;
      const row = sold.get(line.productId) ?? {
        productId: line.productId,
        sku: product.sku,
        description: product.description,
        units: 0,
        revenue: 0,
      };
      row.units += line.quantity;
      row.revenue += gross > 0 ? (line.amount * net) / gross : 0;
      sold.set(line.productId, row);
    }
  }

  const lowStock = input.products
    .flatMap((product): LowStock[] => {
      const units = input.recentUnits.get(product.productId) ?? 0;
      if (units <= 0) return [];
      const daysLeft = Math.max(0, Math.floor((product.available * PACE_DAYS) / units));
      return daysLeft < LOW_STOCK_DAYS ? [{ ...product, weeklyUnits: (units * 7) / PACE_DAYS, daysLeft }] : [];
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || b.weeklyUnits - a.weeklyUnits);

  const days = periodDays(input.period);
  const idleStock = input.products
    .filter(
      (product) =>
        product.onHand > 0 &&
        !sold.has(product.productId) &&
        // New stock had no chance to sell yet.
        (product.stockAgeDays === null || product.stockAgeDays >= days),
    )
    .sort((a, b) => b.onHand - a.onHand);

  return {
    period: input.period,
    stages: stageCounts(input.openOrders, input.now),
    totals: totalsOf(current),
    previous: comparable ? totalsOf(priced.filter((row) => within(row.order.day, before))) : null,
    sales: bucketDays(input.period, byDay),
    bestSellers: [...sold.values()].sort((a, b) => b.units - a.units || b.revenue - a.revenue).slice(0, 8),
    lowStock,
    idleStock,
    influencers: influencerSales(current, input.coupons),
  };
}

function stageCounts(rows: ReportInput["openOrders"], now: Date): StageCount[] {
  return OPEN_STAGES.map((status) => {
    const hours = rows
      .filter((row) => row.status === status)
      .map((row) => (now.getTime() - row.createdAt.getTime()) / 3_600_000);
    return {
      status,
      count: hours.length,
      late: hours.filter((value) => value >= LATE_HOURS).length,
      oldestHours: Math.max(0, Math.floor(Math.max(0, ...hours))),
    };
  });
}

function influencerSales(
  rows: Array<{ order: ReportOrder; net: number }>,
  coupons: ReportCoupon[],
): InfluencerSales[] {
  const byCode = new Map(coupons.map((coupon) => [coupon.code.trim().toUpperCase(), coupon]));
  const people = new Map<string, InfluencerSales>();
  for (const { order, net } of rows) {
    const code = order.code?.trim().toUpperCase();
    if (!code) continue;
    const coupon = byCode.get(code);
    const known = Boolean(coupon?.influencer);
    const name = coupon?.influencer ?? code;
    const key = `${known}:${name}`;
    const person = people.get(key) ?? { name, known, orders: 0, revenue: 0, discount: 0, commission: 0 };
    person.orders += 1;
    person.revenue += net;
    person.discount += order.discount;
    person.commission += known ? (net * (coupon?.commissionPct ?? 0)) / 100 : 0;
    people.set(key, person);
  }
  return [...people.values()].sort((a, b) => b.revenue - a.revenue);
}

/** The first day whose orders are needed, for the sales and for the comparison. */
export function firstDayNeeded(period: Period) {
  return previousPeriod(period).from;
}

export function paceStart(today: string) {
  return addDays(today, 1 - PACE_DAYS);
}

/**
 * What sold, who drove it, and likely reasons. Pure functions, no database.
 * A period is `days` long and ends yesterday; it is compared with the equal
 * period just before it.
 */
import { addDays, daysBetween, seasonDays, type SeasonId, type SeasonShare } from "@/domain/forecast";

export type SaleOrder = {
  id: string;
  day: string;
  code: string | null;
  discount: number;
  channel: string;
  store: boolean;
  /** The customer's first order ever. */
  firstOrder: boolean;
};

export type SaleLine = { orderId: string; productId: string; quantity: number; unitPrice: number };

export type InsightProduct = { productId: string; sku: string; description: string; category: string | null };

export type CouponOwner = { code: string; influencer: string | null; commissionPct: number };

export type InsightInput = {
  today: string;
  days: number;
  orders: SaleOrder[];
  lines: SaleLine[];
  products: InsightProduct[];
  coupons: CouponOwner[];
  lifts: SeasonShare;
  /** Days in the current and earlier period with nothing on the shelf. */
  emptyDays: Map<string, { now: number; before: number }>;
  /** First day each product was ever sold. */
  firstSold: Map<string, string>;
  /** False when history does not reach the start of the earlier period. */
  comparable: boolean;
};

export type Reason =
  | { kind: "season"; season: SeasonId; ending: boolean; changePct: number }
  | { kind: "influencer"; influencer: string; units: number; of: number }
  | { kind: "stock"; days: number }
  | { kind: "restock"; days: number }
  | { kind: "price"; changePct: number }
  | { kind: "bulk"; units: number; of: number }
  | { kind: "new"; since: string }
  | { kind: "category"; category: string; changePct: number }
  | { kind: "store_wide"; changePct: number }
  | { kind: "unknown" };

export type Trend = "up" | "down" | "steady";

export type ProductInsight = InsightProduct & {
  units: number;
  previousUnits: number;
  revenue: number;
  trend: Trend;
  changePct: number | null;
  reasons: Reason[];
};

export type InfluencerInsight = {
  name: string;
  /** False for a code that is not registered, or has no influencer. */
  known: boolean;
  orders: number;
  previousOrders: number;
  revenue: number;
  newCustomerPct: number;
  averageOrder: number;
  commission: number;
  discount: number;
  topProduct: string | null;
};

export type ChannelInsight = { channel: string; orders: number; previousOrders: number; revenue: number };

export type SalesInsights = {
  from: string;
  to: string;
  comparable: boolean;
  totals: {
    revenue: number;
    previousRevenue: number;
    orders: number;
    previousOrders: number;
    averageOrder: number;
    influencerPct: number;
  };
  influencers: InfluencerInsight[];
  channels: ChannelInsight[];
  products: ProductInsight[];
};

const pct = (now: number, before: number) => (before > 0 ? Math.round((now / before - 1) * 100) : null);

/** A swing this small happens by chance, so it is not called a trend. */
export function trendOf(now: number, before: number): Trend {
  const change = now - before;
  if (Math.abs(change) < 5 || Math.abs(change) <= 2 * Math.sqrt(now + before)) return "steady";
  return change > 0 ? "up" : "down";
}

export function normaliseCode(code: string | null) {
  return code?.trim().toUpperCase() || null;
}

/** Average season factor over a period, and the season behind most of it. */
function seasonOver(lifts: SeasonShare, from: string, days: number) {
  const totals = new Map<SeasonId, number>();
  for (const season of seasonDays(from, days)) {
    if (season) totals.set(season, (totals.get(season) ?? 0) + (lifts[season] ?? 0) / days);
  }
  const factor = 1 + [...totals.values()].reduce((sum, value) => sum + value, 0);
  return { factor, totals };
}

type Tally = {
  units: number;
  revenue: number;
  biggestOrder: number;
  consumerUnits: number;
  consumerRevenue: number;
  byInfluencer: Map<string, number>;
};

const emptyTally = (): Tally => ({
  units: 0,
  revenue: 0,
  biggestOrder: 0,
  consumerUnits: 0,
  consumerRevenue: 0,
  byInfluencer: new Map(),
});

export function buildInsights(input: InsightInput): SalesInsights {
  const { today, days, comparable } = input;
  const from = addDays(today, -days);
  const previousFrom = addDays(from, -days);
  const orders = new Map(input.orders.map((order) => [order.id, order]));
  const coupons = new Map(input.coupons.map((coupon) => [normaliseCode(coupon.code), coupon]));
  const names = new Map(input.products.map((product) => [product.productId, product.description]));

  function periodOf(day: string): "now" | "before" | null {
    if (day >= from && day < today) return "now";
    return day >= previousFrom && day < from ? "before" : null;
  }

  // Money and units per order and per product, for each period.
  const gross = new Map<string, number>();
  const tallies = { now: new Map<string, Tally>(), before: new Map<string, Tally>() };
  const unitsByInfluencerProduct = new Map<string, Map<string, number>>();
  const orderUnits = new Map<string, number>();
  for (const line of input.lines) {
    const order = orders.get(line.orderId);
    const period = order && periodOf(order.day);
    if (!order || !period) continue;
    const revenue = line.quantity * line.unitPrice;
    gross.set(order.id, (gross.get(order.id) ?? 0) + revenue);
    const tally = tallies[period].get(line.productId) ?? emptyTally();
    tally.units += line.quantity;
    tally.revenue += revenue;
    const key = `${order.id}:${line.productId}`;
    orderUnits.set(key, (orderUnits.get(key) ?? 0) + line.quantity);
    tally.biggestOrder = Math.max(tally.biggestOrder, orderUnits.get(key)!);
    if (!order.store) {
      tally.consumerUnits += line.quantity;
      tally.consumerRevenue += revenue;
    }
    const owner = coupons.get(normaliseCode(order.code))?.influencer;
    if (owner) {
      tally.byInfluencer.set(owner, (tally.byInfluencer.get(owner) ?? 0) + line.quantity);
      if (period === "now") {
        const sold = unitsByInfluencerProduct.get(owner) ?? new Map<string, number>();
        sold.set(line.productId, (sold.get(line.productId) ?? 0) + line.quantity);
        unitsByInfluencerProduct.set(owner, sold);
      }
    }
    tallies[period].set(line.productId, tally);
  }

  const totals = { revenue: 0, previousRevenue: 0, orders: 0, previousOrders: 0, viaInfluencer: 0 };
  const influencers = new Map<string, InfluencerInsight & { newCustomers: number }>();
  const channels = new Map<string, ChannelInsight>();
  for (const order of input.orders) {
    const period = periodOf(order.day);
    if (!period || !gross.has(order.id)) continue;
    const net = Math.max(0, gross.get(order.id)! - order.discount);
    const channel = channels.get(order.channel) ?? {
      channel: order.channel,
      orders: 0,
      previousOrders: 0,
      revenue: 0,
    };
    channels.set(order.channel, channel);
    const code = normaliseCode(order.code);
    const coupon = coupons.get(code);
    const name = coupon?.influencer ?? code;
    const person =
      name === null
        ? null
        : (influencers.get(name) ?? {
            name,
            known: Boolean(coupon?.influencer),
            orders: 0,
            previousOrders: 0,
            revenue: 0,
            newCustomerPct: 0,
            averageOrder: 0,
            commission: 0,
            discount: 0,
            topProduct: null,
            newCustomers: 0,
          });
    if (person) influencers.set(person.name, person);
    if (period === "before") {
      totals.previousRevenue += net;
      totals.previousOrders += 1;
      channel.previousOrders += 1;
      if (person) person.previousOrders += 1;
      continue;
    }
    totals.revenue += net;
    totals.orders += 1;
    channel.orders += 1;
    channel.revenue += net;
    if (!person) continue;
    person.orders += 1;
    person.revenue += net;
    person.discount += order.discount;
    person.commission += person.known ? (net * (coupon?.commissionPct ?? 0)) / 100 : 0;
    if (order.firstOrder) person.newCustomers += 1;
    if (person.known) totals.viaInfluencer += 1;
  }

  const seasonNow = seasonOver(input.lifts, from, days);
  const seasonBefore = seasonOver(input.lifts, previousFrom, days);
  const allUnits = (period: "now" | "before", match: (product: InsightProduct) => boolean) =>
    input.products.reduce(
      (sum, product) => sum + (match(product) ? (tallies[period].get(product.productId)?.units ?? 0) : 0),
      0,
    );
  const shopUnits = { now: allUnits("now", () => true), before: allUnits("before", () => true) };
  const categoryUnits = new Map<string, { now: number; before: number }>();
  for (const { category } of input.products) {
    if (!category || categoryUnits.has(category)) continue;
    const match = (product: InsightProduct) => product.category === category;
    categoryUnits.set(category, { now: allUnits("now", match), before: allUnits("before", match) });
  }

  function reasonsFor(product: InsightProduct, now: Tally, before: Tally, trend: Trend): Reason[] {
    const change = now.units - before.units;
    const up = trend === "up";
    const found: Array<{ weight: number; reason: Reason }> = [];
    /** Keeps a reason only when it accounts for a real part of the change. */
    const add = (part: number, reason: Reason, least = 0.25) => {
      const weight = part / change;
      if (weight >= least) found.push({ weight: Math.min(weight, 1), reason });
    };

    const first = input.firstSold.get(product.productId);
    if (up && before.units === 0 && first && first >= previousFrom) {
      return [{ kind: "new", since: first }];
    }

    const empty = input.emptyDays.get(product.productId) ?? { now: 0, before: 0 };
    if (!up && empty.now - empty.before >= 3) {
      add((-before.units * (empty.now - empty.before)) / days, { kind: "stock", days: empty.now });
    }
    if (up && empty.before - empty.now >= 3) {
      const usual = now.units / Math.max(days - empty.now, 1);
      add(usual * (empty.before - empty.now), { kind: "restock", days: empty.before });
    }

    for (const [influencer, units] of up ? now.byInfluencer : before.byInfluencer) {
      const other = (up ? before : now).byInfluencer.get(influencer) ?? 0;
      add(up ? units - other : other - units, {
        kind: "influencer",
        influencer,
        units,
        of: up ? now.units : before.units,
      });
    }

    const side = up ? now : before;
    if (side.units && side.biggestOrder / side.units >= 0.3) {
      add(up ? side.biggestOrder : -side.biggestOrder, {
        kind: "bulk",
        units: side.biggestOrder,
        of: side.units,
      });
    }

    if (now.consumerUnits && before.consumerUnits) {
      const priceChange =
        now.consumerRevenue / now.consumerUnits / (before.consumerRevenue / before.consumerUnits) - 1;
      // Cheaper should sell more and dearer less; the other way round explains nothing.
      if (Math.abs(priceChange) >= 0.05 && priceChange < 0 === up) {
        found.push({ weight: 0.5, reason: { kind: "price", changePct: Math.round(priceChange * 100) } });
      }
    }

    const seasonChange = seasonNow.factor / seasonBefore.factor - 1;
    const leading = [...new Set([...seasonNow.totals.keys(), ...seasonBefore.totals.keys()])]
      .map((id) => ({ id, by: (seasonNow.totals.get(id) ?? 0) - (seasonBefore.totals.get(id) ?? 0) }))
      .sort((a, b) => (up ? b.by - a.by : a.by - b.by))[0];
    if (leading && Math.abs(seasonChange) >= 0.05) {
      add(before.units * seasonChange, {
        kind: "season",
        season: leading.id,
        ending: !up,
        changePct: Math.round(seasonChange * 100),
      });
    }

    // Wider movement, measured without this product and beyond what the season explains.
    const wider = (total: { now: number; before: number }) => {
      const rest = { now: total.now - now.units, before: total.before - before.units };
      if (rest.before < 20) return null;
      return rest.now / rest.before - 1;
    };
    const category = product.category ? wider(categoryUnits.get(product.category)!) : null;
    const shop = wider(shopUnits);
    if (category !== null && Math.abs(category) >= 0.1 && Math.abs(category - (shop ?? 0)) >= 0.1) {
      add(before.units * (category - Math.max(0, seasonChange * Math.sign(category)) * Math.sign(category)), {
        kind: "category",
        category: product.category!,
        changePct: Math.round(category * 100),
      });
    } else if (shop !== null && Math.abs(shop) >= 0.1) {
      add(before.units * (shop - seasonChange), { kind: "store_wide", changePct: Math.round(shop * 100) });
    }

    found.sort((a, b) => b.weight - a.weight);
    return found.length ? found.slice(0, 2).map((entry) => entry.reason) : [{ kind: "unknown" }];
  }

  const products = input.products
    .map((product): ProductInsight => {
      const now = tallies.now.get(product.productId) ?? emptyTally();
      const before = tallies.before.get(product.productId) ?? emptyTally();
      const trend = comparable ? trendOf(now.units, before.units) : "steady";
      return {
        ...product,
        units: now.units,
        previousUnits: before.units,
        revenue: Math.round(now.revenue),
        trend,
        changePct: comparable ? pct(now.units, before.units) : null,
        reasons: trend === "steady" ? [] : reasonsFor(product, now, before, trend),
      };
    })
    .filter((product) => product.units > 0 || product.previousUnits > 0)
    .sort((a, b) => b.units - a.units || a.sku.localeCompare(b.sku));

  return {
    from,
    to: addDays(today, -1),
    comparable,
    totals: {
      revenue: Math.round(totals.revenue),
      previousRevenue: Math.round(totals.previousRevenue),
      orders: totals.orders,
      previousOrders: totals.previousOrders,
      averageOrder: totals.orders ? Math.round(totals.revenue / totals.orders) : 0,
      influencerPct: totals.orders ? Math.round((totals.viaInfluencer / totals.orders) * 100) : 0,
    },
    influencers: [...influencers.values()]
      .map(({ newCustomers, ...person }) => {
        const sold = [...(unitsByInfluencerProduct.get(person.name) ?? [])].sort((a, b) => b[1] - a[1])[0];
        return {
          ...person,
          revenue: Math.round(person.revenue),
          commission: Math.round(person.commission),
          discount: Math.round(person.discount),
          averageOrder: person.orders ? Math.round(person.revenue / person.orders) : 0,
          newCustomerPct: person.orders ? Math.round((newCustomers / person.orders) * 100) : 0,
          topProduct: sold ? (names.get(sold[0]) ?? null) : null,
        };
      })
      .sort((a, b) => Number(b.known) - Number(a.known) || b.revenue - a.revenue),
    channels: [...channels.values()]
      .map((channel) => ({ ...channel, revenue: Math.round(channel.revenue) }))
      .sort((a, b) => b.revenue - a.revenue),
    products,
  };
}

/** Days in [from, from+days) that a product had nothing on the shelf all day. */
export function countEmptyDays(
  moves: Array<{ day: string; change: number }>,
  from: string,
  days: number,
) {
  let balance = 0;
  const changes = new Map<number, number>();
  for (const move of moves) {
    const offset = daysBetween(from, move.day);
    if (offset < 0) balance += move.change;
    else changes.set(offset, (changes.get(offset) ?? 0) + move.change);
  }
  let empty = 0;
  for (let day = 0; day < days; day += 1) {
    const start = balance;
    balance += changes.get(day) ?? 0;
    if (start <= 0 && balance <= 0) empty += 1;
  }
  return empty;
}

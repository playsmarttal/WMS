import { addDays, type DailySale } from "@/domain/forecast";
import { poisson, random, sampleSales } from "@/domain/forecast-sample";
import type { CouponOwner, InsightProduct, SaleLine, SaleOrder } from "@/domain/sales-insights";

/**
 * Made-up orders for demonstrating the sales views, generated in memory from
 * the same sample sales as the forecast, plus a few recent events to explain.
 */
export const SAMPLE_COUPONS: CouponOwner[] = [
  { code: "DEMO-NOA", influencer: "נועה (דוגמה)", commissionPct: 10 },
  { code: "DEMO-YOAV", influencer: "יואב (דוגמה)", commissionPct: 12 },
  { code: "DEMO-MAYA", influencer: "מאיה (דוגמה)", commissionPct: 8 },
  { code: "DEMO-DAN", influencer: "דן (דוגמה)", commissionPct: 10 },
];
/** Share of ordinary orders that arrive with each code, and how often it brings a new customer. */
const PULL = [
  { share: 0.05, fresh: 0.7 },
  { share: 0.04, fresh: 0.35 },
  { share: 0.02, fresh: 0.6 },
  { share: 0.01, fresh: 0.3 },
];
const CHANNELS = ["website", "marketplace", "phone"];

type SampleProduct = InsightProduct & { consumerPrice: number };

export function sampleOrders(products: SampleProduct[], today: string, days: number) {
  const from = addDays(today, -days);
  const previousFrom = addDays(from, -days);
  const history = sampleSales(products, today);
  const next = random(`orders-${today}-${days}`);
  const price = new Map(products.map((product) => [product.productId, product.consumerPrice]));
  const emptyDays = new Map<string, { now: number; before: number }>();
  const cheaper = new Set<string>();
  const extra: Array<DailySale & { code?: string }> = [];

  // Recent events, spread over the products that sell enough to show them.
  const sold = new Map<string, number>();
  for (const sale of history) {
    if (sale.day >= previousFrom) sold.set(sale.productId, (sold.get(sale.productId) ?? 0) + sale.quantity);
  }
  const busy = products
    .filter((product) => (sold.get(product.productId) ?? 0) >= 20)
    .sort((a, b) => a.sku.localeCompare(b.sku));
  busy.forEach((product, index) => {
    const perDay = sold.get(product.productId)! / (2 * days);
    const boost = (times: number, code?: string) => {
      for (let day = 0; day < days; day += 1) {
        const quantity = poisson(perDay * times, next);
        if (quantity) extra.push({ productId: product.productId, day: addDays(from, day), quantity, code });
      }
    };
    if (index % 9 === 1) boost(1.6, SAMPLE_COUPONS[(index >> 3) % 2].code);
    if (index % 9 === 4) emptyDays.set(product.productId, { now: Math.round(days * 0.6), before: 0 });
    if (index % 9 === 6) {
      cheaper.add(product.productId);
      boost(1.2);
    }
    if (index % 27 === 8) {
      extra.push({
        productId: product.productId,
        day: addDays(from, Math.floor(days / 2)),
        quantity: Math.ceil(perDay * days * 1.5) + 10,
        code: "BULK",
      });
    }
  });

  const orders: SaleOrder[] = [];
  const lines: SaleLine[] = [];
  let open: { order: SaleOrder; room: number } | null = null;

  function place(day: string, code: string | null, channel: string) {
    const pull = PULL[SAMPLE_COUPONS.findIndex((coupon) => coupon.code === code)];
    const order: SaleOrder = {
      id: `sample-${orders.length + 1}`,
      day,
      code,
      discount: 0,
      channel,
      store: false,
      firstOrder: next() < (pull?.fresh ?? 0.25),
    };
    orders.push(order);
    return order;
  }

  function sell(order: SaleOrder, productId: string, quantity: number) {
    const full = price.get(productId) ?? 0;
    const unitPrice = cheaper.has(productId) && order.day >= from ? Math.round(full * 0.8 * 100) / 100 : full;
    lines.push({ orderId: order.id, productId, quantity, unitPrice });
    if (order.code) order.discount += Math.round(quantity * unitPrice * 0.1 * 100) / 100;
  }

  const all: Array<DailySale & { code?: string }> = [...history.filter((sale) => sale.day >= previousFrom), ...extra];
  all.sort((a, b) => a.day.localeCompare(b.day));
  for (const sale of all) {
    const empty = emptyDays.get(sale.productId);
    if (empty && sale.day >= addDays(today, -empty.now)) continue;
    if (sale.code === "BULK") {
      sell(place(sale.day, null, "phone"), sale.productId, sale.quantity);
      continue;
    }
    for (let left = sale.quantity; left > 0; ) {
      const quantity = Math.min(left, next() < 0.15 ? 2 : 1);
      left -= quantity;
      if (sale.code) {
        sell(place(sale.day, sale.code, "website"), sale.productId, quantity);
        continue;
      }
      if (!open || open.room <= 0 || open.order.day !== sale.day) {
        let pick = next();
        const code = SAMPLE_COUPONS.find((_, i) => (pick -= PULL[i].share) < 0)?.code ?? null;
        const channel = code ? "website" : CHANNELS[next() < 0.68 ? 0 : next() < 0.8 ? 1 : 2];
        open = { order: place(sale.day, code, channel), room: 1 + Math.floor(next() * 3) };
      }
      sell(open.order, sale.productId, quantity);
      open.room -= 1;
    }
  }

  const firstSold = new Map<string, string>();
  for (const sale of history) {
    const known = firstSold.get(sale.productId);
    if (!known || sale.day < known) firstSold.set(sale.productId, sale.day);
  }
  return { orders, lines, history, emptyDays, firstSold };
}

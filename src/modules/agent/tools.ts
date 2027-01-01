import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { orderLines, orders, orderStatusEnum, orderStatusHistory, products } from "@/db/schema";
import { canAccess } from "@/domain/access";
import { canOpenBiView } from "@/domain/bi-views";
import { stockForecast } from "@/domain/forecast-data";
import { loadReport } from "@/domain/report-data";
import { listStockOnHand } from "@/domain/stock";
import { he } from "@/i18n/he";
import { periodSchema } from "@/lib/period";

const MAX_ROWS = 20;

type Tool = {
  name: string;
  description: string;
  /** The same rule as the screen that shows this data. */
  allowed: (roles: string[]) => boolean;
  input: z.ZodType;
  run: (input: never) => Promise<unknown>;
};

const define = <S extends z.ZodType>(
  tool: Omit<Tool, "input" | "run"> & { input: S; run: (input: z.infer<S>) => Promise<unknown> },
) => tool as unknown as Tool;

const search = z.string().trim().max(80).optional().describe("Part of the product name, SKU or barcode. Leave out for all.");

/** Every word must appear, in any order, so "בובה אדומה" also finds "אדומה, בובה". */
export function matches(query: string | undefined, fields: Array<string | null>) {
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return (query ?? "").toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

/** Says how many rows were left out, so a cut list is never read as the whole. */
const cut = <T>(rows: T[]) => ({ total: rows.length, shown: Math.min(rows.length, MAX_ROWS), rows: rows.slice(0, MAX_ROWS) });

const label = (status: keyof typeof he.status) => he.status[status];

/** Warehouse time. The database answers in UTC, which would read as two or three hours early. */
const localTime = (at: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" }).format(at);

const rounded = <T extends { revenue: number }>(row: T) => ({ ...row, revenue: Math.round(row.revenue) });
const totalsOf = <T extends { revenue: number; averageOrder: number }>(row: T) => ({
  ...rounded(row),
  averageOrder: Math.round(row.averageOrder),
});

/** Read only. No tool returns a customer's name, phone, address or email, or free-text notes. */
const TOOLS: Tool[] = [
  define({
    name: "find_stock",
    description:
      "Current stock per product, in units: on the shelf, reserved for orders, free to promise, and the shelf code to pick from.",
    allowed: (roles) => canAccess(roles, "stock") || canAccess(roles, "products"),
    input: z.object({
      search,
      order: z.enum(["sku", "least_available", "most_available"]).default("sku"),
    }),
    run: async (input) => {
      const rows = (await listStockOnHand())
        .filter((row) => matches(input.search, [row.sku, row.barcode, row.description]))
        .map(({ sku, description, onHand, reserved, available, pickLocation }) => ({
          sku,
          description,
          onHand,
          reserved,
          available,
          pickLocation,
        }));
      if (input.order !== "sku") {
        const sign = input.order === "least_available" ? 1 : -1;
        rows.sort((a, b) => sign * (a.available - b.available));
      }
      return cut(rows);
    },
  }),
  define({
    name: "orders_overview",
    description: "How many orders are in each status now, and the newest orders of one status when a status is given.",
    allowed: (roles) => canAccess(roles, "orders"),
    input: z.object({ status: z.enum(orderStatusEnum.enumValues).optional() }),
    run: async ({ status }) => {
      const db = getDb();
      const counts = await db
        .select({ status: orders.status, count: sql<number>`count(*)::int` })
        .from(orders)
        .groupBy(orders.status);
      const newest = status
        ? await db
            .select({ order: orders.externalId, createdAt: orders.createdAt })
            .from(orders)
            .where(eq(orders.status, status))
            .orderBy(desc(orders.createdAt))
            .limit(MAX_ROWS)
        : undefined;
      return { counts: counts.map((row) => ({ status: label(row.status), count: row.count })),
        newest: newest?.map((row) => ({ ...row, createdAt: localTime(row.createdAt) })),
      };
    },
  }),
  define({
    name: "find_order",
    description: "One order by its order number: status, status history and the products in it. No customer details.",
    allowed: (roles) => canAccess(roles, "orders"),
    input: z.object({ order: z.string().trim().min(1).max(80).describe("The order number exactly as written") }),
    run: async ({ order }) => {
      const db = getDb();
      const [row] = await db
        .select({ id: orders.id, order: orders.externalId, status: orders.status, createdAt: orders.createdAt })
        .from(orders)
        .where(eq(sql`lower(${orders.externalId})`, order.toLowerCase()))
        .limit(1);
      if (!row) return { found: false };
      const [lines, history] = await Promise.all([
        db
          .select({ sku: products.sku, description: products.description, quantity: orderLines.quantity })
          .from(orderLines)
          .innerJoin(products, eq(products.id, orderLines.productId))
          .where(eq(orderLines.orderId, row.id)),
        db
          .select({ status: orderStatusHistory.status, at: orderStatusHistory.createdAt })
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, row.id))
          .orderBy(orderStatusHistory.createdAt),
      ]);
      return {
        found: true,
        order: row.order,
        status: label(row.status),
        createdAt: localTime(row.createdAt),
        lines,
        history: history.map((step) => ({ status: label(step.status), at: localTime(step.at) })),
      };
    },
  }),
  define({
    name: "forecast",
    description:
      "Demand forecast per product: expected sales in the next 28 days, the day stock runs out, the last day to order and the suggested order quantity. The available number here also subtracts orders waiting for stock, so it can be lower than in find_stock. Most urgent first. state: now = order now, soon = order within 14 days.",
    allowed: (roles) => canOpenBiView(roles, "operations"),
    input: z.object({ search, state: z.enum(["now", "soon", "ok", "no_sales"]).optional() }),
    run: async (input) => {
      const settings = { leadDays: 14, coverDays: 28 };
      const real = await stockForecast({ source: "real", ...settings });
      const answer = real.forecast ? real : await stockForecast({ source: "sample", ...settings });
      const urgency = { now: 0, soon: 1, ok: 2, no_sales: 3 };
      const rows = (answer.forecast?.rows ?? [])
        .filter((row) => (!input.state || row.state === input.state) && matches(input.search, [row.sku, row.description]))
        .sort((a, b) => urgency[a.state] - urgency[b.state] || (a.orderByDay ?? "9999").localeCompare(b.orderByDay ?? "9999"))
        .map(({ sku, description, available, incoming, state, next28, stockoutDay, orderByDay, suggestedQty }) => ({
          sku,
          description,
          available,
          incoming,
          state,
          next28: Math.round(next28),
          stockoutDay,
          orderByDay,
          suggestedQty,
        }));
      return { basedOn: answer.source === "real" ? "real sales" : "MADE-UP DEMO SALES, not real", ...cut(rows) };
    },
  }),
  define({
    name: "sales_report",
    description: "Sales between two dates, both included, at most 366 days: revenue in ILS, orders, units and best sellers.",
    allowed: (roles) => canAccess(roles, "reports"),
    input: periodSchema,
    run: async (period) => {
      const { totals, previous, bestSellers } = await loadReport(period);
      return {
        totals: totalsOf(totals),
        previousPeriod: previous && totalsOf(previous),
        bestSellers: bestSellers.slice(0, 10).map(({ sku, description, units, revenue }) =>
          rounded({ sku, description, units, revenue }),
        ),
      };
    },
  }),
];

export const toolsFor = (roles: string[]) => TOOLS.filter((tool) => tool.allowed(roles));

/** Checks the role again: a name the model made up, or was talked into, opens nothing. */
export async function runTool(roles: string[], name: string, input: unknown): Promise<{ text: string; failed: boolean }> {
  const tool = toolsFor(roles).find((entry) => entry.name === name);
  if (!tool) return { text: "This person's role does not allow this.", failed: true };
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) return { text: `Invalid input: ${parsed.error.message}`, failed: true };
  try {
    return { text: JSON.stringify(await tool.run(parsed.data as never)), failed: false };
  } catch (error) {
    console.error(`agent tool ${name} failed`, error);
    return { text: "The system could not read this now.", failed: true };
  }
}

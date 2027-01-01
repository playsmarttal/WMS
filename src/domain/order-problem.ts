import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { he } from "@/i18n/he";

/** Tells the people who chose this alert that an order was stopped. Never blocks the worker who reported it. */
export async function announceProblem(orderId: string, what: string, reason: string) {
  try {
    const [order] = await getDb().select({ externalId: orders.externalId }).from(orders).where(eq(orders.id, orderId));
    const { sendNotice } = await import("@/domain/mvp");
    await sendNotice({
      kind: "order_problem",
      subject: he.alerts.problemSubject,
      body: `${order?.externalId ?? orderId} · ${what}: ${reason}`,
    });
  } catch (error) {
    console.error("order problem was not announced", error);
  }
}

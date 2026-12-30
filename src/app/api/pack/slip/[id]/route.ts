import { eq } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/db";
import { orderLines, orders, packTasks, products } from "@/db/schema";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";
import { escapeHtml } from "@/lib/security";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pack], { qa: false });
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  const db = getDb();
  const [task] = await db.select().from(packTasks).where(eq(packTasks.id, id)).limit(1);
  if (!task) return new NextResponse("missing", { status: 404 });
  const [order] = await db.select().from(orders).where(eq(orders.id, task.orderId)).limit(1);
  if (!order) return new NextResponse("missing", { status: 404 });
  const lines = await db
    .select({ sku: products.sku, description: products.description, quantity: orderLines.quantity })
    .from(orderLines)
    .innerJoin(products, eq(products.id, orderLines.productId))
    .where(eq(orderLines.orderId, order.id));
  const rows = lines
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.sku)}</td><td>${escapeHtml(line.description)}</td><td>${line.quantity}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="he" dir="rtl"><body>
    <h1>תעודת אריזה</h1>
    <p>${escapeHtml(order.externalId)} · ${escapeHtml(order.recipientName)}</p>
    <p>${escapeHtml(order.deliveryInstruction ?? "")}</p>
    <table>${rows}</table>
    <h2>מניפסט חנות</h2>
    <p>${escapeHtml(order.deliveryMethod)}</p>
  </body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

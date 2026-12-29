import { desc, eq } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { createSimulatedOrder } from "@/domain/orders";
import { requireServiceToken } from "@/lib/service-auth";
import { orderCreateSchema, parseBody } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  try {
    requireServiceToken(req);
    const externalId = new URL(req.url).searchParams.get("externalId");
    const db = getDb();
    const rows = await db
      .select({
        id: orders.id,
        externalId: orders.externalId,
        status: orders.status,
        type: orders.type,
        recipientName: orders.recipientName,
        shipCity: orders.shipCity,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(externalId ? eq(orders.externalId, externalId) : undefined)
      .orderBy(desc(orders.createdAt))
      .limit(50);
    return NextResponse.json({ orders: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("service token") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    requireServiceToken(req);
    const body = parseBody(orderCreateSchema, await req.json());
    return NextResponse.json(await createSimulatedOrder(body));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("service token") ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

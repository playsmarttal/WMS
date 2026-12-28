import { connection, NextResponse } from "next/server";
import { listStockOnHand } from "@/domain/stock";
import { requireServiceToken } from "@/lib/service-auth";

export async function GET(req: Request) {
  await connection();
  try {
    requireServiceToken(req);
    const stock = await listStockOnHand();
    return NextResponse.json({
      stock: stock.map((row) => ({
        productId: row.productId,
        sku: row.sku,
        onHand: row.onHand,
        available: row.available,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("service token") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

import { asc } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/db";
import { products } from "@/db/schema";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [
    "admin",
    "ops",
    "operations",
    "sales",
    "marketing",
    "purchasing",
    "picker",
    "packer",
    "receiving",
  ]);
  if (auth instanceof NextResponse) return auth;
  try {
    const db = getDb();
    const items = await db.select().from(products).orderBy(asc(products.sku));
    const warehouseOnly = auth.user.roles.every((role) =>
      ["picker", "packer", "receiving"].includes(role),
    );
    return NextResponse.json({
      products: warehouseOnly
        ? items.map((item) => ({ ...item, storePrice: null, consumerPrice: item.consumerPrice }))
        : items,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { asc } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { products } from "@/db/schema";

export async function GET() {
  await connection();
  try {
    const db = getDb();
    const items = await db.select().from(products).orderBy(asc(products.sku));
    return NextResponse.json({ products: items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

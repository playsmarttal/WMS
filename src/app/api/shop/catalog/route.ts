import { connection, NextResponse } from "next/server";
import { listShopCatalog } from "@/domain/shop";

export async function GET() {
  await connection();
  try {
    const products = await listShopCatalog();
    return NextResponse.json({ products });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

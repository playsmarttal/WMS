import { connection, NextResponse } from "next/server";
import { listWarehouseCatalog } from "@/domain/warehouse-catalog";

export async function GET() {
  await connection();
  try {
    return NextResponse.json({ products: await listWarehouseCatalog() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

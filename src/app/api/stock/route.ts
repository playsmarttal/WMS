import { connection } from "next/server";
import { NextResponse } from "next/server";
import { listStockOnHand } from "@/domain/stock";

export async function GET() {
  await connection();
  try {
    const stock = await listStockOnHand();
    return NextResponse.json({ stock });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

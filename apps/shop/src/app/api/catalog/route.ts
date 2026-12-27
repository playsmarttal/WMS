import { NextResponse } from "next/server";
import { fetchCatalog } from "@/lib/warehouse";

export async function GET() {
  try {
    return NextResponse.json({ products: await fetchCatalog() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

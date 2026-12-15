import { connection } from "next/server";
import { NextResponse } from "next/server";
import { createSimulatedOrder } from "@/domain/orders";

export async function POST(req: Request) {
  await connection();
  try {
    const body = await req.json();
    const result = await createSimulatedOrder(body);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

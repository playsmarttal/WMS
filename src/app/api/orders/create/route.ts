import { connection } from "next/server";
import { NextResponse } from "next/server";
import { createSimulatedOrder } from "@/domain/orders";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["sales", "ops", "picker"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json();
    const result = await createSimulatedOrder({ ...body, userId: auth.user.id });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

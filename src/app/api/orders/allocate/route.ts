import { connection } from "next/server";
import { NextResponse } from "next/server";
import { allocateOrder } from "@/domain/allocate";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.orders]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as { orderId?: string };
    if (!body.orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }
    const result = await allocateOrder(body.orderId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

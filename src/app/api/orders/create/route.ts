import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { createSimulatedOrder } from "@/domain/orders";
import { withUser } from "@/lib/api-auth";
import { orderCreateSchema, parseBody } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.orders]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(orderCreateSchema, await req.json());
    const result = await createSimulatedOrder({ ...body, userId: auth.user.id });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

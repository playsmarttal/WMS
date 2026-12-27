import { connection, NextResponse } from "next/server";
import { checkoutShopOrder } from "@/domain/shop";
import { parseBody, shopCheckoutSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  try {
    const body = parseBody(shopCheckoutSchema, await req.json());
    const result = await checkoutShopOrder(body);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

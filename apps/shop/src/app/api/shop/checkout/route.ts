import { NextResponse } from "next/server";
import { checkoutShopOrder } from "@/lib/checkout";
import { parseBody, shopCheckoutSchema } from "@/lib/validators";

export async function POST(req: Request) {
  try {
    const body = parseBody(shopCheckoutSchema, await req.json());
    return NextResponse.json(await checkoutShopOrder(body));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

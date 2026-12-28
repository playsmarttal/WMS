import { connection } from "next/server";
import { NextResponse } from "next/server";
import { startPack } from "@/domain/pack";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";
import { parseBody, packStartSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pack]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(packStartSchema, await req.json());
    const task = await startPack(body.basketBarcode, auth.user.id, body.orderId);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

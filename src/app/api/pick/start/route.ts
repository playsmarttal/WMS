import { connection } from "next/server";
import { NextResponse } from "next/server";
import { startPick } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";
import { parseBody, pickStartSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(pickStartSchema, await req.json());
    const task = await startPick(body.orderId, body.basketBarcode, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

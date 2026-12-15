import { connection } from "next/server";
import { NextResponse } from "next/server";
import { startPick } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as { orderId?: string; basketBarcode?: string };
    if (!body.orderId || !body.basketBarcode) {
      return NextResponse.json(
        { error: "orderId and basketBarcode are required" },
        { status: 400 },
      );
    }
    const task = await startPick(body.orderId, body.basketBarcode, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

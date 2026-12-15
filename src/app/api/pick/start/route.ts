import { connection } from "next/server";
import { NextResponse } from "next/server";
import { startPick } from "@/domain/pick";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as { orderId?: string; basketBarcode?: string };
    if (!body.orderId || !body.basketBarcode) {
      return NextResponse.json(
        { error: "orderId and basketBarcode are required" },
        { status: 400 },
      );
    }
    const task = await startPick(body.orderId, body.basketBarcode);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

import { connection } from "next/server";
import { NextResponse } from "next/server";
import { startPack } from "@/domain/pack";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["packer", "ops", "picker"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as { basketBarcode?: string };
    if (!body.basketBarcode) {
      return NextResponse.json({ error: "basketBarcode is required" }, { status: 400 });
    }
    const task = await startPack(body.basketBarcode, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

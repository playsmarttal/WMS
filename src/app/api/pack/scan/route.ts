import { connection } from "next/server";
import { NextResponse } from "next/server";
import { scanPackLine } from "@/domain/pack";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["packer", "ops", "picker"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as {
      packTaskLineId?: string;
      barcode?: string;
      clientScanId?: string;
    };
    if (!body.packTaskLineId || !body.barcode || !body.clientScanId) {
      return NextResponse.json(
        { error: "packTaskLineId, barcode, clientScanId required" },
        { status: 400 },
      );
    }
    const task = await scanPackLine({
      packTaskLineId: body.packTaskLineId,
      barcode: body.barcode,
      clientScanId: body.clientScanId,
      userId: auth.user.id,
    });
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

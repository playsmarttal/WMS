import { connection } from "next/server";
import { NextResponse } from "next/server";
import { scanPickLine } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["picker", "ops"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await req.json()) as {
      pickTaskLineId?: string;
      barcode?: string;
      clientScanId?: string;
    };
    if (!body.pickTaskLineId || !body.barcode || !body.clientScanId) {
      return NextResponse.json(
        { error: "pickTaskLineId, barcode, clientScanId required" },
        { status: 400 },
      );
    }
    const task = await scanPickLine({
      pickTaskLineId: body.pickTaskLineId,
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

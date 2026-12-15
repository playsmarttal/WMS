import { connection } from "next/server";
import { NextResponse } from "next/server";
import { scanPackLine } from "@/domain/pack";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as {
      packTaskLineId?: string;
      barcode?: string;
      clientScanId?: string;
    };
    if (!body.packTaskLineId || !body.barcode || !body.clientScanId) {
      return NextResponse.json(
        { error: "packTaskLineId, barcode, and clientScanId are required" },
        { status: 400 },
      );
    }
    const task = await scanPackLine({
      packTaskLineId: body.packTaskLineId,
      barcode: body.barcode,
      clientScanId: body.clientScanId,
    });
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

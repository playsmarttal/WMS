import { connection } from "next/server";
import { NextResponse } from "next/server";
import { scanPickLine } from "@/domain/pick";

export async function POST(req: Request) {
  await connection();
  try {
    const body = (await req.json()) as {
      pickTaskLineId?: string;
      barcode?: string;
      clientScanId?: string;
    };
    if (!body.pickTaskLineId || !body.barcode || !body.clientScanId) {
      return NextResponse.json(
        { error: "pickTaskLineId, barcode, and clientScanId are required" },
        { status: 400 },
      );
    }
    const task = await scanPickLine({
      pickTaskLineId: body.pickTaskLineId,
      barcode: body.barcode,
      clientScanId: body.clientScanId,
    });
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

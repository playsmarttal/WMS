import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "playsmart-wms",
    time: new Date().toISOString(),
  });
}

import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getPickTask } from "@/domain/pick";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await connection();
  try {
    const { id } = await ctx.params;
    const task = await getPickTask(id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

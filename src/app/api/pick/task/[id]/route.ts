import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { pickQuantityMode } from "@/domain/mvp";
import { getPickTask } from "@/domain/pick";
import { withUser } from "@/lib/api-auth";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pick]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const task = await getPickTask(id);
    return NextResponse.json({ task, quantityMode: await pickQuantityMode() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

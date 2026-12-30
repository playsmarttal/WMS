import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { getPackTask } from "@/domain/pack";
import { packTaskFor } from "@/domain/role-data";
import { withUser } from "@/lib/api-auth";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pack]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const task = await getPackTask(id);
    return NextResponse.json({ task: packTaskFor(auth.user.roles, task) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

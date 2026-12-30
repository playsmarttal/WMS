import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { listOpsBoard } from "@/domain/holds";
import { maskContactsFor } from "@/domain/role-data";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.ops]);
  if (auth instanceof NextResponse) return auth;
  try {
    const board = await listOpsBoard();
    const canAct =
      auth.user.roles.includes("ops") || auth.user.roles.includes("admin");
    return NextResponse.json({
      ...board,
      holds: board.holds.map((row) => maskContactsFor(auth.user.roles, row)),
      canAct,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

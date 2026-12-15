import { NextResponse } from "next/server";
import {
  requireRole,
  type SessionUser,
  userFromRequest,
} from "@/domain/session";

export async function withUser(
  req: Request,
  roles: string[],
): Promise<{ user: SessionUser } | NextResponse> {
  try {
    const user = await userFromRequest(req);
    requireRole(user, roles);
    return { user };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unauthorized";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}

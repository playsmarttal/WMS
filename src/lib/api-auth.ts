import { NextResponse } from "next/server";
import {
  requireRole,
  type SessionUser,
  userFromRequest,
} from "@/domain/session";
import { requireApiToken } from "@/lib/security";

export async function withUser(
  req: Request,
  roles: string[],
): Promise<{ user: SessionUser } | NextResponse> {
  try {
    requireApiToken(req);
    const user = await userFromRequest(req);
    requireRole(user, roles);
    return { user };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unauthorized";
    const status = message.includes("API token") ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }
}

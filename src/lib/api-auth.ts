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
    const signedOut = error instanceof Error && error.name === "NotSignedInError";
    const status = message.includes("API token") || signedOut ? 401 : 403;
    const code = signedOut
      ? "signed_out"
      : error instanceof Error && error.name === "RoleDeniedError"
        ? "forbidden"
        : undefined;
    return NextResponse.json({ error: message, code }, { status });
  }
}

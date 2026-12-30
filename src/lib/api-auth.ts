import { NextResponse } from "next/server";
import { isReadOnly, qaMayRead, READ_ONLY_TEXT } from "@/domain/access";
import {
  requireRole,
  type SessionUser,
  userFromRequest,
} from "@/domain/session";

/** With `qa: false`, a tester is refused too. For pages that print customer details. */
export async function withUser(
  req: Request,
  roles: string[],
  { qa = true }: { qa?: boolean } = {},
): Promise<{ user: SessionUser } | NextResponse> {
  try {
    const user = await userFromRequest(req);
    if (qa && req.method === "GET" && qaMayRead(user.roles, roles)) return { user };
    if (req.method !== "GET" && isReadOnly(user.roles)) {
      return NextResponse.json({ error: READ_ONLY_TEXT, code: "forbidden" }, { status: 403 });
    }
    requireRole(user, roles);
    return { user };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unauthorized";
    const signedOut = error instanceof Error && error.name === "NotSignedInError";
    const status = signedOut ? 401 : 403;
    const code = signedOut
      ? "signed_out"
      : error instanceof Error && error.name === "RoleDeniedError"
        ? "forbidden"
        : undefined;
    return NextResponse.json({ error: message, code }, { status });
  }
}

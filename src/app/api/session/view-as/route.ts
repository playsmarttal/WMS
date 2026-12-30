import { connection, NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import { NotSignedInError, sessionCookie, userFromCookie } from "@/domain/session";
import { VIEW_AS_COOKIE, viewAsValue } from "@/domain/view-as";
import { he } from "@/i18n/he";
import { parseBody, viewAsSchema } from "@/lib/validators";

/** Looks at the system through one role, or with null goes back. Reads the person's own roles, not the viewed one. */
export async function POST(req: Request) {
  await connection();
  try {
    const session = await sessionCookie();
    const user = await userFromCookie(session);
    if (!session || !user) {
      return NextResponse.json({ error: new NotSignedInError().message, code: "signed_out" }, { status: 401 });
    }
    if (!user.roles.includes("admin")) {
      return NextResponse.json({ error: he.viewAs.adminOnly, code: "forbidden" }, { status: 403 });
    }
    const { role } = parseBody(viewAsSchema, await req.json());
    await recordAudit({
      userId: user.id,
      action: role ? "view_as_started" : "view_as_ended",
      entityType: "user",
      entityId: user.id,
      detail: role ?? undefined,
    });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(VIEW_AS_COOKIE, role ? viewAsValue(session, role) : "", {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      // Without an age it also ends when the browser closes.
      ...(role ? {} : { maxAge: 0 }),
    });
    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

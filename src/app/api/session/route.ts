import { connection } from "next/server";
import { NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import {
  SESSION_COOKIE,
  loadSessionView,
  resolveUser,
  sessionFromRequest,
} from "@/domain/session";
import { signSessionEmail } from "@/domain/session-cookie";
import { allowLocalSignIn, googleSignInConfigured } from "@/lib/security";
import { parseBody, sessionSwitchSchema } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  try {
    const { user } = await loadSessionView(req);
    return NextResponse.json({
      user,
      users: user ? [user] : [],
      localSignIn: allowLocalSignIn(),
      googleConfigured: googleSignInConfigured(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    if (!allowLocalSignIn()) {
      return NextResponse.json({ error: "יש להתחבר עם Google" }, { status: 403 });
    }
    const body = parseBody(sessionSwitchSchema, await req.json());
    let user;
    try {
      user = await resolveUser(body.email);
    } catch {
      await recordAudit({
        action: "login_failed",
        entityType: "user",
        detail: body.email,
      });
      return NextResponse.json({ error: "התחברות נכשלה" }, { status: 401 });
    }
    await recordAudit({
      userId: user.id,
      action: "login",
      entityType: "user",
      entityId: user.id,
      detail: user.email,
    });
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE, await signSessionEmail(user.email), {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  await connection();
  try {
    const user = await sessionFromRequest(req);
    if (user) {
      await recordAudit({ userId: user.id, action: "logout", entityType: "user", entityId: user.id, detail: user.email });
    }
  } catch (error) {
    // Signing out must work even when it cannot be logged.
    console.error("logout was not logged", error);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return res;
}

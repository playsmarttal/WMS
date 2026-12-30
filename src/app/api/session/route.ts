import { connection } from "next/server";
import { NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import {
  SESSION_COOKIE,
  loadSessionView,
  resolveUser,
  sessionFromRequest,
} from "@/domain/session";
import { endCurrentSession, startSession } from "@/domain/session-lifecycle";
import { signInMethods } from "@/domain/sign-in";
import { allowLocalSignIn, googleSignInConfigured } from "@/lib/security";
import { parseBody, sessionSwitchSchema } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  try {
    const [{ user }, methods] = await Promise.all([loadSessionView(req), signInMethods()]);
    return NextResponse.json({
      user,
      users: user ? [user] : [],
      localSignIn: allowLocalSignIn(),
      googleConfigured: googleSignInConfigured(),
      passwordSignIn: methods.password,
      passkeySignIn: methods.passkey,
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
    const session = await startSession(user);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE, session.value, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: session.maxAge,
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
  try {
    await endCurrentSession();
  } catch (error) {
    // The browser must still drop its cookie. A copy then lasts until it expires.
    console.error("sessions were not revoked at sign-out", error);
  }
  return res;
}

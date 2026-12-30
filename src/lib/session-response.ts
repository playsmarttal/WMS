import { NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import { SESSION_COOKIE, type SessionUser } from "@/domain/session";
import { startSession } from "@/domain/session-lifecycle";
import { SignInError } from "@/domain/sign-in";

/** Adds a new signed session cookie to a response. */
export async function withSession<T extends NextResponse>(res: T, user: SessionUser): Promise<T> {
  const session = await startSession(user);
  res.cookies.set(SESSION_COOKIE, session.value, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: session.maxAge,
  });
  return res;
}

export async function signedIn(user: SessionUser) {
  await recordAudit({ userId: user.id, action: "login", entityType: "user", entityId: user.id, detail: user.email });
  return withSession(NextResponse.json({ user }), user);
}

/** Known refusals keep their message. Anything else is logged and stays private. */
export function signInFailure(error: unknown) {
  if (error instanceof SignInError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof Error && error.name === "ZodError") {
    return NextResponse.json({ error: "הפרטים שנשלחו לא תקינים" }, { status: 400 });
  }
  console.error("sign-in request failed", error);
  return NextResponse.json({ error: "הפעולה נכשלה. נסו שוב בעוד רגע." }, { status: 500 });
}

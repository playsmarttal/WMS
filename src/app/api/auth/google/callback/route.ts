import { NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import { resolveUser, SESSION_COOKIE } from "@/domain/session";
import { signSessionEmail } from "@/domain/session-cookie";
import { OAUTH_STATE_COOKIE } from "../route";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const cookieState = req.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${OAUTH_STATE_COOKIE}=`))
    ?.slice(OAUTH_STATE_COOKIE.length + 1);
  if (!code || !clientId || !clientSecret || !state || !cookieState || state !== cookieState) {
    return NextResponse.redirect(new URL("/login", url.origin));
  }
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) return NextResponse.redirect(new URL("/login", url.origin));
  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  const profile = (await profileRes.json()) as { email?: string };
  try {
    const user = await resolveUser(profile.email);
    await recordAudit({ userId: user.id, action: "login", entityType: "user", entityId: user.id, detail: user.email });
    const res = NextResponse.redirect(new URL("/", url.origin));
    res.cookies.set(SESSION_COOKIE, await signSessionEmail(user.email), {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });
    res.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch {
    await recordAudit({ action: "login_failed", entityType: "user", detail: profile.email });
    return NextResponse.redirect(new URL("/login", url.origin));
  }
}

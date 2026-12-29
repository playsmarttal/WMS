import { NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import { resolveUser, SESSION_COOKIE } from "@/domain/session";
import { startSession } from "@/domain/session-lifecycle";
import { appOrigin } from "@/lib/app-origin";
import { verifiedGoogleEmail, type GoogleProfile } from "@/lib/google-profile";
import { OAUTH_REDIRECT_COOKIE, OAUTH_STATE_COOKIE } from "../route";

function cookieValue(req: Request, name: string): string | undefined {
  return req.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

function decodedCookie(req: Request, name: string): string | undefined {
  const value = cookieValue(req, name);
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const cookieState = decodedCookie(req, OAUTH_STATE_COOKIE);
  const savedRedirect = decodedCookie(req, OAUTH_REDIRECT_COOKIE);
  const origin = appOrigin(req, savedRedirect);
  const redirectUri =
    savedRedirect === `${origin}/api/auth/google/callback`
      ? savedRedirect
      : `${origin}/api/auth/google/callback`;
  if (!code || !clientId || !clientSecret || !state || !cookieState || state !== cookieState) {
    return NextResponse.redirect(new URL("/login", origin));
  }
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) return NextResponse.redirect(new URL("/login", origin));
  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  const profile = (await profileRes.json().catch(() => ({}))) as GoogleProfile;
  try {
    const user = await resolveUser(profileRes.ok ? verifiedGoogleEmail(profile) : null);
    await recordAudit({ userId: user.id, action: "login", entityType: "user", entityId: user.id, detail: user.email });
    const session = await startSession(user);
    const res = NextResponse.redirect(new URL("/", origin));
    res.cookies.set(SESSION_COOKIE, session.value, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: session.maxAge,
    });
    res.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    res.cookies.set(OAUTH_REDIRECT_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch {
    await recordAudit({ action: "login_failed", entityType: "user", detail: profile.email });
    return NextResponse.redirect(new URL("/login?signin=denied", origin));
  }
}

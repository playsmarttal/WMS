import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export const SESSION_SECRET_KEY = "session_signing_secret";

/** One long shift. After this the server refuses the cookie and the person signs in again. */
export const SESSION_SECONDS = 60 * 60 * 12;

export type SessionClaims = {
  email: string;
  /** Must match users.session_version. Signing out or deactivating raises that number. */
  version: number;
};

async function sessionSecret(): Promise<string> {
  const db = getDb();
  const [existing] = await db.select().from(settings).where(eq(settings.key, SESSION_SECRET_KEY)).limit(1);
  if (existing?.value) return existing.value;
  const value = randomBytes(32).toString("hex");
  try {
    await db.insert(settings).values({ key: SESSION_SECRET_KEY, value });
    return value;
  } catch {
    const [again] = await db.select().from(settings).where(eq(settings.key, SESSION_SECRET_KEY)).limit(1);
    if (!again?.value) throw new Error("Session secret unavailable");
    return again.value;
  }
}

function signature(secret: string, payload: string): Buffer {
  return createHmac("sha256", secret).update(`v2.${payload}`).digest();
}

/** The expiry is signed with the rest, so a copied or edited cookie cannot outlive it. */
export function sealSession(secret: string, claims: SessionClaims, now = Date.now()): string {
  const issued = Math.floor(now / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      email: claims.email.trim().toLowerCase(),
      version: claims.version,
      iat: issued,
      exp: issued + SESSION_SECONDS,
    }),
    "utf8",
  ).toString("base64url");
  return `v2.${payload}.${signature(secret, payload).toString("base64url")}`;
}

export function openSession(secret: string, cookie: string | undefined, now = Date.now()): SessionClaims | null {
  const parts = cookie?.trim().split(".") ?? [];
  if (parts.length !== 3 || parts[0] !== "v2") return null;
  const expected = signature(secret, parts[1]);
  const actual = Buffer.from(parts[2], "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const { email, version, exp } = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (typeof email !== "string" || !email || !Number.isInteger(version) || !Number.isInteger(exp)) return null;
    return exp > now / 1000 ? { email, version } : null;
  } catch {
    return null;
  }
}

/** When a valid cookie was issued, in milliseconds. */
export function sessionStart(secret: string, cookie: string | undefined, now = Date.now()): number | null {
  if (!cookie || !openSession(secret, cookie, now)) return null;
  const { iat } = JSON.parse(Buffer.from(cookie.trim().split(".")[1], "base64url").toString("utf8"));
  return Number.isInteger(iat) ? iat * 1000 : null;
}

export async function readSessionStart(cookie: string | undefined): Promise<number | null> {
  return sessionStart(await sessionSecret(), cookie);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return sealSession(await sessionSecret(), claims);
}

export async function readSession(cookie: string | undefined): Promise<SessionClaims | null> {
  if (!cookie) return null;
  return openSession(await sessionSecret(), cookie);
}

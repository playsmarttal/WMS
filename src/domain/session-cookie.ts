import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export const SESSION_SECRET_KEY = "session_signing_secret";

/** An admin chooses how long a sign-in lasts. Without a choice, one long shift. */
export const SESSION_HOURS_KEY = "session_hours";
export const SESSION_HOURS = [1, 2, 4, 8, 12, 24] as const;
const DEFAULT_HOURS = 12;
export const SESSION_SECONDS = 60 * 60 * DEFAULT_HOURS;

export function sessionSeconds(setting: string | undefined): number {
  return 60 * 60 * (SESSION_HOURS.find((hours) => String(hours) === setting) ?? DEFAULT_HOURS);
}

export type SessionClaims = {
  email: string;
  /** Must match users.session_version. Signing out or deactivating raises that number. */
  version: number;
};

/** The signing secret and the chosen length, read together because every request needs both. */
async function sessionRules(): Promise<{ secret: string; seconds: number }> {
  const db = getDb();
  const read = async () => {
    const rows = await db.select().from(settings).where(inArray(settings.key, [SESSION_SECRET_KEY, SESSION_HOURS_KEY]));
    return new Map(rows.map((row) => [row.key, row.value]));
  };
  const saved = await read();
  const seconds = sessionSeconds(saved.get(SESSION_HOURS_KEY));
  const existing = saved.get(SESSION_SECRET_KEY);
  if (existing) return { secret: existing, seconds };
  const value = randomBytes(32).toString("hex");
  try {
    await db.insert(settings).values({ key: SESSION_SECRET_KEY, value });
    return { secret: value, seconds };
  } catch {
    const again = (await read()).get(SESSION_SECRET_KEY);
    if (!again) throw new Error("Session secret unavailable");
    return { secret: again, seconds };
  }
}

function signature(secret: string, payload: string): Buffer {
  return createHmac("sha256", secret).update(`v2.${payload}`).digest();
}

/** The expiry is signed with the rest, so a copied or edited cookie cannot outlive it. */
export function sealSession(secret: string, claims: SessionClaims, now = Date.now(), seconds = SESSION_SECONDS): string {
  const issued = Math.floor(now / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      email: claims.email.trim().toLowerCase(),
      version: claims.version,
      iat: issued,
      exp: issued + seconds,
    }),
    "utf8",
  ).toString("base64url");
  return `v2.${payload}.${signature(secret, payload).toString("base64url")}`;
}

/** A shorter time chosen later also applies to people who are already signed in. */
export function openSession(
  secret: string,
  cookie: string | undefined,
  now = Date.now(),
  seconds = Infinity,
): SessionClaims | null {
  const parts = cookie?.trim().split(".") ?? [];
  if (parts.length !== 3 || parts[0] !== "v2") return null;
  const expected = signature(secret, parts[1]);
  const actual = Buffer.from(parts[2], "base64url");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const { email, version, iat, exp } = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (typeof email !== "string" || !email || !Number.isInteger(version) || !Number.isInteger(exp) || !Number.isInteger(iat)) return null;
    return Math.min(exp, iat + seconds) > now / 1000 ? { email, version } : null;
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
  return sessionStart((await sessionRules()).secret, cookie);
}

export async function signSession(claims: SessionClaims): Promise<{ value: string; maxAge: number }> {
  const { secret, seconds } = await sessionRules();
  return { value: sealSession(secret, claims, Date.now(), seconds), maxAge: seconds };
}

export async function readSession(cookie: string | undefined): Promise<SessionClaims | null> {
  if (!cookie) return null;
  const { secret, seconds } = await sessionRules();
  return openSession(secret, cookie, Date.now(), seconds);
}

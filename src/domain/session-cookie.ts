import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export const SESSION_SECRET_KEY = "session_signing_secret";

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

function signature(secret: string, email: string): string {
  return createHmac("sha256", secret).update(email).digest("base64url");
}

export async function signSessionEmail(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const secret = await sessionSecret();
  return `v1.${Buffer.from(normalized, "utf8").toString("base64url")}.${signature(secret, normalized)}`;
}

export async function readSessionEmail(cookie: string | undefined): Promise<string | null> {
  const raw = cookie?.trim() ?? "";
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  let email = "";
  try {
    email = Buffer.from(parts[1], "base64url").toString("utf8").trim().toLowerCase();
  } catch {
    return null;
  }
  if (!email) return null;
  const secret = await sessionSecret();
  const expected = Buffer.from(signature(secret, email));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return email;
}

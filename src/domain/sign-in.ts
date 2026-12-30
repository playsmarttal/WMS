import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { passkeys, passwordLinks, settings, userPasswords, users } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { checkPassword, hashPassword, passwordProblem, wasteOneCheck } from "@/domain/password";
import { resolveUser, type SessionUser } from "@/domain/session";
import { revokeSessions } from "@/domain/session-lifecycle";

export type SignInMethods = { password: boolean; passkey: boolean };

const MAX_FAILURES = 8;
const LOCK_MINUTES = 15;
const EMAIL_LINK_MINUTES = 30;
const ADMIN_LINK_HOURS = 72;
const EMAIL_LINKS_PER_HOUR = 3;

/** Shown for every refused password, so it never says which part was wrong. */
export const WRONG_PASSWORD = `הפרטים לא נכונים. אחרי ${MAX_FAILURES} ניסיונות הכניסה עם סיסמה ננעלת ל־${LOCK_MINUTES} דקות.`;
export const BAD_LINK = "הקישור לא תקף או שכבר נעשה בו שימוש. בקשו קישור חדש.";

export class SignInError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "SignInError";
  }
}

export async function signInMethods(): Promise<SignInMethods> {
  const rows = await getDb()
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, ["login_password", "login_passkey"]));
  const on = (key: string) => rows.some((row) => row.key === key && row.value === "1");
  return { password: on("login_password"), passkey: on("login_passkey") };
}

export async function requireMethod(method: keyof SignInMethods) {
  if (!(await signInMethods())[method]) throw new SignInError("שיטת הכניסה הזו כבויה", 403);
}

/** Email when there is an @, otherwise username. A name that fits two people fits nobody. */
async function findPerson(login: string) {
  const value = login.trim().toLowerCase();
  if (!value) return null;
  const rows = await getDb()
    .select({ id: users.id, name: users.name, email: users.email, username: users.username })
    .from(users)
    .where(
      and(
        eq(users.active, true),
        value.includes("@") ? sql`lower(${users.email}) = ${value}` : sql`lower(${users.username}) = ${value}`,
      ),
    )
    .limit(2);
  return rows.length === 1 ? rows[0] : null;
}

export async function signInWithPassword(login: string, password: string): Promise<SessionUser> {
  await requireMethod("password");
  const db = getDb();
  const person = await findPerson(login);
  const [saved] = person
    ? await db
        .select({
          hash: userPasswords.hash,
          locked: sql<boolean>`coalesce(${userPasswords.lockedUntil} > now(), false)`,
        })
        .from(userPasswords)
        .where(eq(userPasswords.userId, person.id))
    : [];

  if (person && saved && !saved.locked) {
    if (await checkPassword(password, saved.hash)) {
      await db
        .update(userPasswords)
        .set({ failedCount: 0, lockedUntil: null })
        .where(eq(userPasswords.userId, person.id));
      return resolveUser(person.email);
    }
    // One statement, so tries sent together are all counted. An old lock starts a new count.
    const tries = sql`case when ${userPasswords.lockedUntil} is null then ${userPasswords.failedCount} + 1 else 1 end`;
    await db
      .update(userPasswords)
      .set({
        failedCount: tries,
        lockedUntil: sql`case when ${tries} >= ${MAX_FAILURES} then now() + make_interval(mins => ${LOCK_MINUTES}) end`,
      })
      .where(
        and(
          eq(userPasswords.userId, person.id),
          sql`(${userPasswords.lockedUntil} is null or ${userPasswords.lockedUntil} <= now())`,
        ),
      );
  } else {
    await wasteOneCheck(password);
  }
  await recordAudit({
    action: "login_failed",
    entityType: "user",
    // People sometimes type the password in the name field, so unknown text is not logged.
    detail: person?.email ?? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login.trim()) ? login.trim().toLowerCase() : undefined),
  });
  throw new SignInError(WRONG_PASSWORD, 401);
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

/** Only a digest is stored. The token itself exists in the link and nowhere else. */
async function createLink(userId: string, source: "email" | "admin", minutes: number) {
  const token = randomBytes(32).toString("base64url");
  await getDb()
    .insert(passwordLinks)
    .values({
      userId,
      source,
      tokenHash: digest(token),
      expiresAt: new Date(Date.now() + minutes * 60_000),
    });
  return token;
}

/** Null when there is nobody to send to, or enough links were sent this hour. */
export async function requestPasswordLink(login: string) {
  await requireMethod("password");
  const db = getDb();
  const person = await findPerson(login);
  if (!person) return null;
  await db.delete(passwordLinks).where(lt(passwordLinks.expiresAt, new Date(Date.now() - 60 * 60_000)));
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(passwordLinks)
    .where(
      and(
        eq(passwordLinks.userId, person.id),
        eq(passwordLinks.source, "email"),
        gt(passwordLinks.createdAt, new Date(Date.now() - 60 * 60_000)),
      ),
    );
  if (recent >= EMAIL_LINKS_PER_HOUR) return null;
  const token = await createLink(person.id, "email", EMAIL_LINK_MINUTES);
  await recordAudit({ action: "password_link_requested", entityType: "user", entityId: person.id, detail: person.email });
  return { name: person.name, email: person.email, token, minutes: EMAIL_LINK_MINUTES };
}

async function activePerson(userId: string) {
  const [person] = await getDb()
    .select({ id: users.id, name: users.name, email: users.email, username: users.username })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.active, true)));
  if (!person) throw new SignInError("המשתמש לא נמצא או מושבת", 404);
  return person;
}

export async function createAdminLink(userId: string, actorId: string) {
  await requireMethod("password");
  const person = await activePerson(userId);
  const token = await createLink(person.id, "admin", ADMIN_LINK_HOURS * 60);
  await recordAudit({
    userId: actorId,
    action: "password_link_created",
    entityType: "user",
    entityId: person.id,
    detail: person.email,
  });
  return { token, hours: ADMIN_LINK_HOURS };
}

async function savePassword(person: Awaited<ReturnType<typeof activePerson>>, password: string) {
  const problem = passwordProblem(password, person);
  if (problem) throw new SignInError(problem);
  const values = { hash: await hashPassword(password), failedCount: 0, lockedUntil: null, updatedAt: new Date() };
  await getDb()
    .insert(userPasswords)
    .values({ userId: person.id, ...values })
    .onConflictDoUpdate({ target: userPasswords.userId, set: values });
}

/** Sets a password from a link. The link works once, and every open session ends. */
export async function redeemPasswordLink(token: string, password: string) {
  await requireMethod("password");
  const db = getDb();
  const valid = and(eq(passwordLinks.tokenHash, digest(token)), gt(passwordLinks.expiresAt, new Date()));
  const [link] = await db.select({ userId: passwordLinks.userId }).from(passwordLinks).where(valid);
  if (!link) throw new SignInError(BAD_LINK);
  const person = await activePerson(link.userId).catch(() => {
    throw new SignInError(BAD_LINK);
  });
  const problem = passwordProblem(password, person);
  // Checked before the link is used up, so a weak password does not waste it.
  if (problem) throw new SignInError(problem);
  const used = await db.delete(passwordLinks).where(valid).returning({ id: passwordLinks.id });
  if (used.length === 0) throw new SignInError(BAD_LINK);
  await savePassword(person, password);
  await db.delete(passwordLinks).where(eq(passwordLinks.userId, person.id));
  await revokeSessions(person.id);
  await recordAudit({ userId: person.id, action: "password_set", entityType: "user", entityId: person.id, detail: person.email });
}

/** For someone who is signed in. The caller checks how recent the sign-in is. */
export async function changePassword(userId: string, input: { current?: string; next: string; recent: boolean }) {
  await requireMethod("password");
  const db = getDb();
  const person = await activePerson(userId);
  const [saved] = await db
    .select({ hash: userPasswords.hash })
    .from(userPasswords)
    .where(eq(userPasswords.userId, userId));
  if (saved && !(await checkPassword(input.current ?? "", saved.hash))) {
    throw new SignInError("הסיסמה הנוכחית לא נכונה");
  }
  if (!saved && !input.recent) throw new SignInError(SIGN_IN_AGAIN, 403);
  await savePassword(person, input.next);
  await db.delete(passwordLinks).where(eq(passwordLinks.userId, userId));
  await revokeSessions(userId);
  await recordAudit({ userId, action: "password_set", entityType: "user", entityId: userId, detail: person.email });
}

export const SIGN_IN_AGAIN = "לשינוי הזה צריך כניסה חדשה. צאו מהמערכת, היכנסו שוב ונסו תוך 15 דקות.";

export async function signInState(userId: string) {
  const db = getDb();
  const [[password], devices] = await Promise.all([
    db.select({ updatedAt: userPasswords.updatedAt }).from(userPasswords).where(eq(userPasswords.userId, userId)),
    db
      .select({
        id: passkeys.id,
        name: passkeys.name,
        createdAt: passkeys.createdAt,
        lastUsedAt: passkeys.lastUsedAt,
      })
      .from(passkeys)
      .where(eq(passkeys.userId, userId))
      .orderBy(passkeys.createdAt),
  ]);
  return { passwordSince: password?.updatedAt ?? null, devices };
}

/** For a lost phone or a leaked password. Google sign-in still works. */
export async function clearSignIn(userId: string, actorId: string) {
  const db = getDb();
  const [person] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  if (!person) throw new SignInError("המשתמש לא נמצא", 404);
  await db.transaction(async (tx) => {
    await tx.delete(userPasswords).where(eq(userPasswords.userId, userId));
    await tx.delete(passwordLinks).where(eq(passwordLinks.userId, userId));
    await tx.delete(passkeys).where(eq(passkeys.userId, userId));
  });
  await revokeSessions(userId);
  await recordAudit({ userId: actorId, action: "sign_in_cleared", entityType: "user", entityId: userId, detail: person.email });
}

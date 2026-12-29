import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { sessionCookie, userFromCookie, type SessionUser } from "@/domain/session";
import { SESSION_SECONDS, signSession } from "@/domain/session-cookie";

/** A new signed cookie for someone who has just proved who they are. */
export async function startSession(user: SessionUser): Promise<{ value: string; maxAge: number }> {
  const [row] = await getDb()
    .select({ version: users.sessionVersion })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  if (!row) throw new Error(`User not found: ${user.email}`);
  return { value: await signSession({ email: user.email, version: row.version }), maxAge: SESSION_SECONDS };
}

/** Ends every session of this person, on every device. Copied cookies stop working too. */
export async function revokeSessions(userId: string): Promise<void> {
  await getDb()
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId));
}

/** Signs out the person behind the request's cookie, if there is one. */
export async function endCurrentSession(): Promise<void> {
  const user = await userFromCookie(await sessionCookie());
  if (user) await revokeSessions(user.id);
}

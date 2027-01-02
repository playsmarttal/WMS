import { and, asc, count, eq, gt, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { auditEvents, codeBotMembers, codeChanges, userDetails, users, type CodeChangeStatus } from "@/db/schema";

export type Change = typeof codeChanges.$inferSelect & { person: string };
type Fields = Partial<typeof codeChanges.$inferInsert>;

/** Every state in which a change is still going somewhere. */
export const ACTIVE = ["building", "ready", "trial", "queued", "staging_start", "staging", "staging_end"] as const;
export const HOLDING = ["staging_start", "staging", "staging_end"] as const;

const rows = () =>
  getDb()
    .select({ change: codeChanges, person: users.name })
    .from(codeChanges)
    .innerJoin(users, eq(users.id, codeChanges.userId))
    .$dynamic();
const flat = (found: { change: typeof codeChanges.$inferSelect; person: string }[]): Change[] =>
  found.map(({ change, person }) => ({ ...change, person }));

export async function levelOf(userId: string): Promise<number> {
  const [row] = await getDb().select().from(codeBotMembers).where(eq(codeBotMembers.userId, userId)).limit(1);
  return row?.level ?? 0;
}

export async function setLevel(userId: string, level: number) {
  const db = getDb();
  if (level === 0) await db.delete(codeBotMembers).where(eq(codeBotMembers.userId, userId));
  else {
    await db
      .insert(codeBotMembers)
      .values({ userId, level })
      .onConflictDoUpdate({ target: codeBotMembers.userId, set: { level, updatedAt: new Date() } });
  }
}

export async function changeById(id: string): Promise<Change | null> {
  return flat(await rows().where(eq(codeChanges.id, id)).limit(1))[0] ?? null;
}

export async function changeByIssue(issue: number): Promise<Change | null> {
  return flat(await rows().where(eq(codeChanges.issue, issue)).limit(1))[0] ?? null;
}

export const changesIn = async (statuses: readonly CodeChangeStatus[]): Promise<Change[]> =>
  flat(await rows().where(inArray(codeChanges.status, [...statuses])).orderBy(asc(codeChanges.updatedAt)));

export const holder = async (): Promise<Change | null> => (await changesIn(HOLDING))[0] ?? null;

export async function draft(values: { userId: string; title: string; request: string; fixes?: string }): Promise<string> {
  const db = getDb();
  // A newer proposal replaces one that was never approved.
  await db.delete(codeChanges).where(and(eq(codeChanges.userId, values.userId), eq(codeChanges.status, "draft")));
  const [row] = await db.insert(codeChanges).values(values).returning({ id: codeChanges.id });
  return row.id;
}

/**
 * Moves a change on, only from the states given. Returns false when it was
 * already moved, for example by a second press. Staging takes one change at a
 * time, which the database enforces.
 */
export async function move(id: string, from: readonly CodeChangeStatus[], to: CodeChangeStatus, fields: Fields = {}) {
  try {
    const moved = await getDb()
      .update(codeChanges)
      .set({ ...fields, status: to, updatedAt: new Date() })
      .where(and(eq(codeChanges.id, id), inArray(codeChanges.status, [...from])))
      .returning({ id: codeChanges.id });
    return moved.length === 1;
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
    if (code === "23505") return false;
    throw error;
  }
}

/** An approved correction goes into the change it corrects, and the draft is gone. */
export async function mergeFix(fix: Change): Promise<Change | null> {
  if (!fix.fixes) return fix;
  const db = getDb();
  await db.update(codeChanges).set({ title: fix.title, request: fix.request }).where(eq(codeChanges.id, fix.fixes));
  await db.delete(codeChanges).where(eq(codeChanges.id, fix.id));
  return changeById(fix.fixes);
}

export const update = (id: string, fields: Fields) => getDb().update(codeChanges).set(fields).where(eq(codeChanges.id, id));

/** True for one caller only, so each result is handled once. */
export async function claimComment(id: string, comment: number) {
  const claimed = await getDb()
    .update(codeChanges)
    .set({ lastComment: comment })
    .where(and(eq(codeChanges.id, id), lt(codeChanges.lastComment, comment)))
    .returning({ id: codeChanges.id });
  return claimed.length === 1;
}

export async function buildsToday(userId: string) {
  const [row] = await getDb()
    .select({ total: count() })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.userId, userId),
        eq(auditEvents.action, "code_change"),
        gt(auditEvents.createdAt, sql`now() - interval '24 hours'`),
      ),
    );
  return row.total;
}

export async function chatOf(userId: string): Promise<number | null> {
  const [row] = await getDb()
    .select({ telegram: userDetails.telegram })
    .from(userDetails)
    .innerJoin(users, eq(users.id, userDetails.userId))
    .where(and(eq(userDetails.userId, userId), eq(users.active, true)))
    .limit(1);
  const chat = Number(row?.telegram);
  return Number.isSafeInteger(chat) && chat > 0 ? chat : null;
}

/** People who decide what stays for the release, other than the one given. */
export async function keepers(except: string): Promise<string[]> {
  const found = await getDb()
    .select({ id: codeBotMembers.userId })
    .from(codeBotMembers)
    .where(and(eq(codeBotMembers.level, 3), ne(codeBotMembers.userId, except)));
  return found.map((row) => row.id);
}

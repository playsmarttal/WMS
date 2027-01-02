import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { userDetails, users } from "@/db/schema";
import { resolveUser } from "@/domain/session";

/** The active user whose Telegram this is. Two users with one Telegram is a mistake, so neither is assumed. */
export async function personOf(chatId: number) {
  const rows = await getDb()
    .select({ email: users.email })
    .from(userDetails)
    .innerJoin(users, eq(users.id, userDetails.userId))
    .where(and(eq(userDetails.telegram, String(chatId)), eq(users.active, true)))
    .limit(2);
  return rows.length === 1 ? resolveUser(rows[0].email) : null;
}

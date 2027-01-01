import { createHash, randomBytes } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { telegramLinks } from "@/db/schema";
import { telegramBotName } from "@/lib/service-clients";

const digest = (code: string) => createHash("sha256").update(code).digest("hex");

/**
 * A link that opens the bot of this environment. When the person presses Start,
 * Telegram tells the notify service, which saves their ID. Null without a bot.
 */
export async function createTelegramLink({ userId, hours }: { userId?: string; hours: number }) {
  const bot = await telegramBotName();
  if (!bot) return null;
  const db = getDb();
  await db.delete(telegramLinks).where(lt(telegramLinks.expiresAt, new Date(Date.now() - 7 * 86_400_000)));
  const code = randomBytes(18).toString("base64url");
  await db.insert(telegramLinks).values({
    codeHash: digest(code),
    userId: userId ?? null,
    expiresAt: new Date(Date.now() + hours * 3_600_000),
  });
  return {
    bot,
    code,
    link: `https://t.me/${bot}?start=${code}`,
    groupLink: `https://t.me/${bot}?startgroup=${code}`,
  };
}

/** The person or group that opened the link, or null when nobody has yet. */
export async function linkedChat(code: string): Promise<{ id: string; name: string } | null> {
  const [row] = await getDb().select().from(telegramLinks).where(eq(telegramLinks.codeHash, digest(code))).limit(1);
  return row?.chatId ? { id: row.chatId, name: row.chatName ?? row.chatId } : null;
}

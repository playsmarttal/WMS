import Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { userDetails, users } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { warehouseToday } from "@/domain/forecast-data";
import { resolveUser } from "@/domain/session";
import { he } from "@/i18n/he";
import { createRateLimiter } from "@/lib/rate-limit";
import { telegramBotName } from "@/lib/service-clients";
import { answer, type Turn } from "./answer";
import { agentConfig } from "./config";
import { botName, sendText, setWebhook, showTyping } from "./telegram";

export { agentConfig, isFromTelegram } from "./config";

export type Update = {
  update_id: number;
  message?: { text?: string; chat: { id: number; type: string } };
};

const text = he.agent;
const MAX_QUESTION = 1000;
/** A conversation is forgotten after this long without a message. It is never saved. */
const FORGET_MS = 30 * 60_000;
const KEEP_TURNS = 8;

const perPerson = createRateLimiter({ limit: 30, windowMs: 60 * 60_000 });
const chats = new Map<number, { turns: Turn[]; at: number }>();
const working = new Set<number>();
const seen = new Set<number>();

/** Telegram sends a message again when it is unsure that it arrived. */
function isRepeat(updateId: number) {
  if (seen.has(updateId)) return true;
  seen.add(updateId);
  if (seen.size > 1000) seen.delete(seen.values().next().value!);
  return false;
}

/** The active user whose Telegram this is. Two users with one Telegram is a mistake, so neither is assumed. */
async function personOf(chatId: number) {
  const rows = await getDb()
    .select({ email: users.email })
    .from(userDetails)
    .innerJoin(users, eq(users.id, userDetails.userId))
    .where(and(eq(userDetails.telegram, String(chatId)), eq(users.active, true)))
    .limit(2);
  return rows.length === 1 ? resolveUser(rows[0].email) : null;
}

function recentTurns(chatId: number, now: number): Turn[] {
  for (const [id, chat] of chats) if (now - chat.at > FORGET_MS) chats.delete(id);
  return chats.get(chatId)?.turns ?? [];
}

async function respond(chatId: number, question: string | undefined, config: { botToken: string; apiKey: string }) {
  const person = await personOf(chatId);
  if (!person) return text.unknown;
  if (!question) return text.textOnly;
  if (/^\/start\b/.test(question)) return text.welcome;
  if (/^\/new\b/.test(question)) {
    chats.delete(chatId);
    return text.forgotten;
  }
  if (question.length > MAX_QUESTION) return text.tooLong;
  if (working.has(chatId)) return text.busy;
  if (!perPerson(person.id).ok) return text.tooMany;

  working.add(chatId);
  const typing = setInterval(() => void showTyping(config.botToken, chatId), 4500);
  try {
    void showTyping(config.botToken, chatId);
    const client = new Anthropic({ apiKey: config.apiKey, timeout: 60_000, maxRetries: 2 });
    const turns: Turn[] = [...recentTurns(chatId, Date.now()), { role: "user", content: question }];
    const reply = await answer((params) => client.messages.create(params), person.roles, warehouseToday(), turns);
    // What was asked stays between the person and the bot. The log shows only what was read.
    await recordAudit({
      userId: person.id,
      action: "agent_question",
      entityType: "agent",
      detail: [...new Set(reply.tools)].join(", ") || undefined,
    });
    if (!reply.text) return text.failed;
    chats.set(chatId, {
      turns: [...turns, { role: "assistant" as const, content: reply.text }].slice(-KEEP_TURNS),
      at: Date.now(),
    });
    return reply.text;
  } finally {
    clearInterval(typing);
    working.delete(chatId);
  }
}

export async function handleUpdate(update: Update) {
  const config = agentConfig();
  const message = update.message;
  // In a group, everyone would read answers that only one person may see.
  if (!config || !message || message.chat.type !== "private" || isRepeat(update.update_id)) return;
  const chatId = message.chat.id;
  try {
    await sendText(config.botToken, chatId, await respond(chatId, message.text?.trim(), config));
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error("agent did not answer", status ?? "", error instanceof Error ? error.message : error);
    await sendText(config.botToken, chatId, text.failed).catch(() => undefined);
  }
}

/** Asks Telegram to send the bot's messages here. Runs once, when the server starts. */
export async function connectAgent(origin: string) {
  const config = agentConfig();
  if (!config) return;
  const [own, warehouse] = await Promise.all([botName(config.botToken), telegramBotName()]);
  // One bot has one reader. Taking over the warehouse bot would stop it connecting people.
  if (own === warehouse) throw new Error("CLAUDE_BOT_TOKEN is the warehouse bot's token");
  await setWebhook(config.botToken, origin);
  console.log(`agent connected to @${own}`);
}

import Anthropic from "@anthropic-ai/sdk";
import { telegramBotName } from "@/lib/service-clients";
import type { Turn } from "@/modules/agent/answer";
import { codeBotToken } from "@/modules/agent/config";
import { personOf } from "@/modules/agent/person";
import { botName, pressed, sendText, setWebhook, showTyping, type Button } from "@/modules/agent/telegram";
import { codeBotConfig, LEVELS, type CodeBotConfig } from "./config";
import * as flow from "./flow";
import * as store from "./store";
import { talk } from "./talk";
import { say } from "./text";

export { codeBotToken, isFromTelegram } from "@/modules/agent/config";

type Chat = { id: number; type: string };
export type Update = {
  message?: { text?: string; chat: Chat };
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat: Chat } };
};
type Person = { id: string; level: number };
type Reply = string | { text: string; choices: Button[] };

const MAX_MESSAGE = 1500;
const FORGET_MS = 60 * 60_000;
const TICK_MS = 5 * 60_000;

/** Conversations live in memory only. The approved request is what is saved. */
const chats = new Map<number, { turns: Turn[]; fixing: string | null; at: number }>();
const working = new Set<number>();

function chatOf(chatId: number) {
  const now = Date.now();
  for (const [id, chat] of chats) if (now - chat.at > FORGET_MS) chats.delete(id);
  const chat = chats.get(chatId) ?? { turns: [], fixing: null, at: now };
  chat.at = now;
  chats.set(chatId, chat);
  return chat;
}

async function discuss(config: CodeBotConfig, chatId: number, person: Person, message: string): Promise<Reply> {
  if (message.length > MAX_MESSAGE) return say.tooLong;
  if (working.has(chatId)) return say.busy;
  working.add(chatId);
  void showTyping(config.botToken, chatId);
  const typing = setInterval(() => void showTyping(config.botToken, chatId), 4500);
  try {
    const chat = chatOf(chatId);
    const fixing = chat.fixing ? await store.changeById(chat.fixing) : null;
    const active = (await store.changesIn(store.ACTIVE)).filter((change) => change.id !== fixing?.id && change.issue);
    const client = new Anthropic({ apiKey: config.apiKey, timeout: 60_000, maxRetries: 2 });
    const turns: Turn[] = [...chat.turns, { role: "user", content: message }];
    const { text, proposal } = await talk((params) => client.messages.create(params), turns, active, fixing);
    if (!text && !proposal) return say.failed;
    const shown = proposal ? say.propose(proposal.title, proposal.request) : text!;
    chat.turns = [...turns, { role: "assistant" as const, content: shown }].slice(-20);
    if (!proposal) return shown;
    const id = await store.draft({ userId: person.id, ...proposal, ...(fixing ? { fixes: fixing.id } : {}) });
    return { text: text ? `${text}\n\n${shown}` : shown, choices: flow.buttons({ id }, "go", "no") };
  } finally {
    clearInterval(typing);
    working.delete(chatId);
  }
}

async function command(config: CodeBotConfig, chatId: number, person: Person, message: string): Promise<Reply> {
  const [name, value] = message.split(/\s+/);
  if (name === "/start") return say.welcome;
  if (name === "/new") {
    chats.delete(chatId);
    return say.forgotten;
  }
  if (name === "/status") {
    await flow.tick(config);
    const [held, queue, others] = await Promise.all([
      store.holder(),
      store.changesIn(["queued"]),
      store.changesIn(["building", "ready", "trial"]),
    ]);
    return say.status(held, queue, others);
  }
  if (name === "/hold" && person.level >= LEVELS.keep) {
    const hours = Number(value);
    return Number.isInteger(hours) && hours >= 1 && hours <= 168 ? flow.hold(person.id, hours) : say.holdUse;
  }
  if (name === "/free" && person.level >= LEVELS.keep) {
    const held = await store.holder();
    return held && !held.issue && held.userId === person.id ? flow.leave(config, held) : say.nothingHeld;
  }
  return discuss(config, chatId, person, message);
}

async function press(config: CodeBotConfig, chatId: number, person: Person, data: string): Promise<Reply> {
  const [, action, id] = /^([a-z]+\d*):([0-9a-f-]{36})$/.exec(data) ?? [];
  const change = id ? await store.changeById(id) : null;
  if (!change) return say.moved;
  // Only the person who asked, or someone who decides for the release, may move a change.
  if (change.userId !== person.id && person.level < LEVELS.keep) return say.notYours;
  if (["st", "done", "more"].includes(action) || action.startsWith("h")) {
    if (person.level < LEVELS.staging) return say.notAllowed;
  }
  if (action === "keep" && person.level < LEVELS.keep) return say.notAllowed;

  if (action === "go") {
    if (change.status !== "draft") return say.moved;
    chats.delete(chatId);
    return flow.approve(config, change);
  }
  if (action === "again") return change.status === "failed" ? flow.approve(config, change) : say.moved;
  if (action === "no") return flow.drop(config, change);
  if (action === "fix") {
    if (!["ready", "trial", "failed"].includes(change.status)) return say.moved;
    chats.set(chatId, { turns: [], fixing: change.id, at: Date.now() });
    return `מה לתקן ב"${change.title}"?`;
  }
  if (action === "try") return flow.toTrial(config, change);
  if (action === "st") return change.status === "trial" ? flow.askHours(change) : say.moved;
  if (/^h\d+$/.test(action)) return flow.toStaging(config, change, Number(action.slice(1)));
  if (action === "done") return flow.leave(config, change);
  if (action === "more") return flow.extend(config, change, person.level);
  if (action === "keep") return flow.keep(config, change, person.id);
  return say.moved;
}

export async function handleUpdate(update: Update) {
  const token = codeBotToken();
  const query = update.callback_query;
  const chat = update.message?.chat ?? query?.message?.chat;
  if (!token || chat?.type !== "private") return;
  const answer = async (reply: Reply) => {
    const { text, choices } = typeof reply === "string" ? { text: reply, choices: [] } : reply;
    if (text) await sendText(token, chat.id, text, choices);
  };
  try {
    if (query?.message) await pressed(token, query.id, chat.id, query.message.message_id);
    const config = codeBotConfig();
    if (!config) return await answer(say.off);
    const found = await personOf(chat.id);
    if (!found) return await answer(say.unknown);
    const person = { id: found.id, level: await store.levelOf(found.id) };
    if (person.level < LEVELS.trial) return await answer(say.notAllowed);
    if (query) return await answer(await press(config, chat.id, person, query.data ?? ""));
    const message = update.message?.text?.trim();
    await answer(message ? await command(config, chat.id, person, message) : say.textOnly);
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : "";
    console.error("code bot did not answer", status, error instanceof Error ? error.message : error);
    await answer(say.failed).catch(() => undefined);
  }
}

/** GitHub finished a step. Anyone may call this: it only reads results that our own workflow wrote. */
export async function resultsReady(issue: number) {
  const config = codeBotConfig();
  if (config) await flow.syncIssue(config, issue);
}

/** Connects the bot and keeps the time of holds. Runs once, when the server starts. */
export async function connectCodeBot(origin: string) {
  const token = codeBotToken();
  if (!token) return;
  const [own, warehouse] = await Promise.all([botName(token), telegramBotName()]);
  // One bot has one reader. Taking over the warehouse bot would stop it connecting people.
  if (own === warehouse) throw new Error("CLAUDE_BOT_TOKEN is the warehouse bot's token");
  await setWebhook(token, origin);
  console.log(`claude bot connected to @${own}`);
  const config = codeBotConfig();
  if (!config) return;
  const check = () =>
    flow.tick(config).catch((error) => console.error("code bot check failed", error instanceof Error ? error.message : error));
  await check();
  setInterval(check, TICK_MS).unref();
}

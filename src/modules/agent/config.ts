import { createHmac, timingSafeEqual } from "node:crypto";

export const AGENT_MODEL = "claude-opus-5-6";

/** Questions to the warehouse bot are answered only when this is set. */
export const claudeKey = (env: NodeJS.ProcessEnv = process.env) => env.ANTHROPIC_API_KEY?.trim() || null;

/** The Claude bot, for code changes. Never the warehouse bot's token. */
export const codeBotToken = (env: NodeJS.ProcessEnv = process.env) => env.CLAUDE_BOT_TOKEN?.trim() || null;

/** Telegram sends this back with every message, so nobody else can post here. */
export function webhookSecret(botToken: string): string {
  return createHmac("sha256", botToken).update("playsmart-agent-webhook").digest("hex");
}

export function isFromTelegram(received: string | null, botToken: string): boolean {
  const expected = Buffer.from(webhookSecret(botToken));
  const actual = Buffer.from(received ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

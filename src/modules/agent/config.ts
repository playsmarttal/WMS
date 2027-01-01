import { createHmac, timingSafeEqual } from "node:crypto";

export const AGENT_MODEL = "claude-opus-5-6";

/** The agent is off until both secrets are set. It never uses the warehouse bot's token. */
export function agentConfig(env: NodeJS.ProcessEnv = process.env): { botToken: string; apiKey: string } | null {
  const botToken = env.CLAUDE_BOT_TOKEN?.trim();
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  return botToken && apiKey ? { botToken, apiKey } : null;
}

/** Telegram sends this back with every message, so nobody else can post here. */
export function webhookSecret(botToken: string): string {
  return createHmac("sha256", botToken).update("playsmart-agent-webhook").digest("hex");
}

export function isFromTelegram(received: string | null, botToken: string): boolean {
  const expected = Buffer.from(webhookSecret(botToken));
  const actual = Buffer.from(received ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

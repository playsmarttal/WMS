import { webhookSecret } from "./config";

/** Telegram refuses longer messages. */
const MAX_TEXT = 4000;

async function call<T>(botToken: string, method: string, params: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // The address holds the token, so the original error must not travel on.
    throw new Error("Telegram did not answer");
  }
  const json = (await response.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!response.ok || !json.ok) throw new Error(json.description ?? `Telegram ${response.status}`);
  return json.result as T;
}

export const botName = async (botToken: string) => (await call<{ username: string }>(botToken, "getMe", {})).username;

export const setWebhook = (botToken: string, origin: string) =>
  call(botToken, "setWebhook", {
    url: `${origin}/api/agent/telegram`,
    secret_token: webhookSecret(botToken),
    allowed_updates: ["message"],
  });

/** Long answers are cut between lines where possible. */
export function splitText(text: string, max = MAX_TEXT): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const line = rest.lastIndexOf("\n", max);
    const cut = line > max / 2 ? line : max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return rest ? [...parts, rest] : parts;
}

export async function sendText(botToken: string, chatId: number, text: string) {
  for (const part of splitText(text)) await call(botToken, "sendMessage", { chat_id: chatId, text: part });
}

export const showTyping = (botToken: string, chatId: number) =>
  call(botToken, "sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => undefined);

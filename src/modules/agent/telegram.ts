import { webhookSecret } from "./config";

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

export const sendText = (botToken: string, chatId: number, text: string) =>
  call(botToken, "sendMessage", { chat_id: chatId, text });

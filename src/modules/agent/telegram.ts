import { webhookSecret } from "./config";

export type Button = { text: string; data: string };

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
    allowed_updates: ["message", "callback_query"],
  });

/** Buttons go in rows of two, which fits a phone. */
export const sendText = (botToken: string, chatId: number, text: string, buttons: Button[] = []) =>
  call(botToken, "sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 4000),
    link_preview_options: { is_disabled: true },
    ...(buttons.length > 0
      ? {
          reply_markup: {
            inline_keyboard: Array.from({ length: Math.ceil(buttons.length / 2) }, (_, row) =>
              buttons.slice(row * 2, row * 2 + 2).map(({ text: label, data }) => ({ text: label, callback_data: data })),
            ),
          },
        }
      : {}),
  });

export async function sendPictures(botToken: string, chatId: number, pictures: { url: string; caption: string }[]) {
  if (pictures.length === 1) {
    await call(botToken, "sendPhoto", { chat_id: chatId, photo: pictures[0].url, caption: pictures[0].caption });
  } else if (pictures.length > 1) {
    await call(botToken, "sendMediaGroup", {
      chat_id: chatId,
      media: pictures.slice(0, 10).map(({ url, caption }) => ({ type: "photo", media: url, caption })),
    });
  }
}

/** Ends the waiting mark on a pressed button, and takes the buttons off so they are not pressed twice. */
export async function pressed(botToken: string, callbackId: string, chatId: number, messageId: number) {
  await call(botToken, "answerCallbackQuery", { callback_query_id: callbackId }).catch(() => undefined);
  await call(botToken, "editMessageReplyMarkup", { chat_id: chatId, message_id: messageId }).catch(() => undefined);
}

export const showTyping = (botToken: string, chatId: number) =>
  call(botToken, "sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => undefined);

import { after, connection, NextResponse } from "next/server";
import { codeBotToken, handleUpdate, isFromTelegram, type Update } from "@/modules/code-bot";

/** Messages and button presses in the Claude bot, which is only for code changes. */
export async function POST(req: Request) {
  await connection();
  const token = codeBotToken();
  if (!token || !isFromTelegram(req.headers.get("x-telegram-bot-api-secret-token"), token)) {
    return NextResponse.json({ error: "not from Telegram" }, { status: 401 });
  }
  const update = (await req.json()) as Update;
  // Telegram waits only briefly and then sends the message again, so the answer follows later.
  after(() => handleUpdate(update));
  return NextResponse.json({ ok: true });
}

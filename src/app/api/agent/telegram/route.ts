import { after, connection, NextResponse } from "next/server";
import { agentConfig, handleUpdate, isFromTelegram, type Update } from "@/modules/agent";

/** Messages to the Claude bot, sent by Telegram. */
export async function POST(req: Request) {
  await connection();
  const config = agentConfig();
  if (!config || !isFromTelegram(req.headers.get("x-telegram-bot-api-secret-token"), config.botToken)) {
    return NextResponse.json({ error: "not from Telegram" }, { status: 401 });
  }
  const update = (await req.json()) as Update;
  // Telegram waits only briefly and then sends the message again, so the answer follows later.
  after(() => handleUpdate(update));
  return NextResponse.json({ ok: true });
}

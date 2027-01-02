import { connection, NextResponse } from "next/server";
import { claudeKey, codeBotToken } from "@/modules/agent/config";
import { codeBotConfig } from "@/modules/code-bot/config";

export async function GET() {
  await connection();
  // Shows which version is live and what is switched on. Never the values themselves.
  return NextResponse.json({
    ok: true,
    service: "playsmart-wms",
    time: new Date().toISOString(),
    version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null,
    answers: Boolean(claudeKey()),
    claudeBot: Boolean(codeBotToken()),
    codeChanges: Boolean(codeBotConfig()),
  });
}

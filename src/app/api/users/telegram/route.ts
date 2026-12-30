import { randomBytes } from "node:crypto";
import { connection, NextResponse } from "next/server";
import { he } from "@/i18n/he";
import { withUser } from "@/lib/api-auth";
import { findTelegramChat, telegramBotName } from "@/lib/service-clients";
import { parseBody, telegramCodeSchema } from "@/lib/validators";

/** A link that opens the warehouse bot. Whoever presses Start there can then be found by its code. */
export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"], { qa: false });
  if (auth instanceof NextResponse) return auth;
  const bot = await telegramBotName();
  if (!bot) return NextResponse.json({ error: he.users.telegramNoBot }, { status: 400 });
  const code = randomBytes(12).toString("base64url");
  return NextResponse.json({
    bot,
    code,
    link: `https://t.me/${bot}?start=${code}`,
    groupLink: `https://t.me/${bot}?startgroup=${code}`,
  });
}

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { code } = parseBody(telegramCodeSchema, await req.json());
    return NextResponse.json({ chat: await findTelegramChat(code) });
  } catch (error) {
    console.error("telegram chat was not looked up", error);
    return NextResponse.json({ error: he.users.telegramNoBot }, { status: 400 });
  }
}

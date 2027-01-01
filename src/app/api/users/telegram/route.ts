import { connection, NextResponse } from "next/server";
import { createTelegramLink, linkedChat } from "@/domain/telegram-links";
import { he } from "@/i18n/he";
import { withUser } from "@/lib/api-auth";
import { parseBody, telegramCodeSchema, uuid } from "@/lib/validators";

/** A link to the warehouse bot. With a user, their ID is saved as soon as they press Start. */
export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"], { qa: false });
  if (auth instanceof NextResponse) return auth;
  const user = uuid.optional().safeParse(new URL(req.url).searchParams.get("user") ?? undefined);
  if (!user.success) return NextResponse.json({ error: he.onboarding.noUser }, { status: 400 });
  const link = await createTelegramLink({ userId: user.data, hours: 24 }).catch((error) => {
    console.error("telegram link was not made", error);
    return null;
  });
  return link ? NextResponse.json(link) : NextResponse.json({ error: he.users.telegramNoBot }, { status: 400 });
}

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  const { code } = parseBody(telegramCodeSchema, await req.json());
  return NextResponse.json({ chat: await linkedChat(code) });
}

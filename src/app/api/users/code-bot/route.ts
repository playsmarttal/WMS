import { connection, NextResponse } from "next/server";
import { recordAudit } from "@/domain/audit";
import { withUser } from "@/lib/api-auth";
import { codeBotLevelSchema, uuid } from "@/lib/validators";
import { codeBotConfig } from "@/modules/code-bot/config";
import { levelOf, setLevel } from "@/modules/code-bot/store";

/** What a user may do through the Claude bot. Off where the bot does not run, as in production. */
export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  const user = uuid.safeParse(new URL(req.url).searchParams.get("user"));
  if (!user.success) return NextResponse.json({ error: "invalid user" }, { status: 400 });
  return NextResponse.json(codeBotConfig() ? { on: true, level: await levelOf(user.data) } : { on: false, level: 0 });
}

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  const body = codeBotLevelSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid level" }, { status: 400 });
  const { userId, level } = body.data;
  await setLevel(userId, level);
  await recordAudit({ userId: auth.user.id, action: "code_bot_level", entityType: "user", entityId: userId, detail: String(level) });
  return NextResponse.json({ ok: true });
}

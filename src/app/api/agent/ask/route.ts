import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { requireServiceToken } from "@/lib/service-auth";
import { answerMessage } from "@/modules/agent";

const messageSchema = z.object({
  updateId: z.number().int(),
  chatId: z.number().int(),
  text: z.string().nullable(),
});

/** A message that someone wrote to the warehouse bot. The notify service passes it on and sends the answer. */
export async function POST(req: Request) {
  await connection();
  try {
    requireServiceToken(req);
  } catch {
    return NextResponse.json({ error: "Invalid or missing service token" }, { status: 401 });
  }
  const message = messageSchema.safeParse(await req.json().catch(() => null));
  if (!message.success) return NextResponse.json({ error: "invalid message" }, { status: 400 });
  return NextResponse.json({ text: await answerMessage(message.data) });
}

import { connection } from "next/server";
import { NextResponse } from "next/server";
import { reprintLabel } from "@/domain/pack";
import { withUser } from "@/lib/api-auth";
import { parseBody, packTaskIdSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["packer", "ops", "picker"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(packTaskIdSchema, await req.json());
    const task = await reprintLabel(body.packTaskId, auth.user.id);
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

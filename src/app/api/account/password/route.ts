import { connection, NextResponse } from "next/server";
import { changePassword } from "@/domain/sign-in";
import { withAccount } from "@/lib/account-auth";
import { signInFailure, withSession } from "@/lib/session-response";
import { passwordChangeSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  try {
    const { user, recent } = await withAccount(req);
    await changePassword(user.id, { ...passwordChangeSchema.parse(await req.json()), recent });
    // Every other device was signed out. This one stays in.
    return await withSession(NextResponse.json({ ok: true }), user);
  } catch (error) {
    return signInFailure(error);
  }
}

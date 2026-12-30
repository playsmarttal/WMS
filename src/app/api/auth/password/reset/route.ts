import { connection, NextResponse } from "next/server";
import { redeemPasswordLink } from "@/domain/sign-in";
import { signInFailure } from "@/lib/session-response";
import { passwordResetSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  try {
    const { token, password } = passwordResetSchema.parse(await req.json());
    await redeemPasswordLink(token, password);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return signInFailure(error);
  }
}

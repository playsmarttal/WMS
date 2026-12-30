import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { connection, NextResponse } from "next/server";
import { addPasskey, removePasskey } from "@/domain/passkeys";
import { requireRecent, withAccount } from "@/lib/account-auth";
import { signInFailure } from "@/lib/session-response";
import { trustedOrigin } from "@/lib/trusted-origin";
import { passkeyAddSchema, passkeyRemoveSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  try {
    const account = await withAccount(req);
    requireRecent(account);
    const { response, name } = passkeyAddSchema.parse(await req.json());
    await addPasskey(account.user, trustedOrigin(req), response as unknown as RegistrationResponseJSON, name);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return signInFailure(error);
  }
}

export async function DELETE(req: Request) {
  await connection();
  try {
    const { user } = await withAccount(req);
    const { id } = passkeyRemoveSchema.parse(await req.json());
    await removePasskey(user, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return signInFailure(error);
  }
}

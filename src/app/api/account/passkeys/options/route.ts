import { connection, NextResponse } from "next/server";
import { passkeyRegistration } from "@/domain/passkeys";
import { requireRecent, withAccount } from "@/lib/account-auth";
import { signInFailure } from "@/lib/session-response";
import { trustedOrigin } from "@/lib/trusted-origin";

export async function POST(req: Request) {
  await connection();
  try {
    const account = await withAccount(req);
    requireRecent(account);
    return NextResponse.json(await passkeyRegistration(account.user, trustedOrigin(req)));
  } catch (error) {
    return signInFailure(error);
  }
}

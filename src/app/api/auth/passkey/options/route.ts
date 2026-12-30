import { connection, NextResponse } from "next/server";
import { passkeyChallenge } from "@/domain/passkeys";
import { signInFailure } from "@/lib/session-response";
import { trustedOrigin } from "@/lib/trusted-origin";

export async function POST(req: Request) {
  await connection();
  try {
    return NextResponse.json(await passkeyChallenge(trustedOrigin(req)));
  } catch (error) {
    return signInFailure(error);
  }
}

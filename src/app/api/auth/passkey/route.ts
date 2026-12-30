import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { connection } from "next/server";
import { signInWithPasskey } from "@/domain/passkeys";
import { signedIn, signInFailure } from "@/lib/session-response";
import { trustedOrigin } from "@/lib/trusted-origin";
import { passkeySignInSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  try {
    const { response } = passkeySignInSchema.parse(await req.json());
    const user = await signInWithPasskey(trustedOrigin(req), response as unknown as AuthenticationResponseJSON);
    return await signedIn(user);
  } catch (error) {
    return signInFailure(error);
  }
}

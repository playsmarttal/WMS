import { connection, NextResponse } from "next/server";
import { clearSignIn, createAdminLink, signInMethods, signInState } from "@/domain/sign-in";
import { withUser } from "@/lib/api-auth";
import { signInFailure } from "@/lib/session-response";
import { trustedOrigin } from "@/lib/trusted-origin";
import { userSignInQuerySchema, userSignInSchema } from "@/lib/validators";

/** Admin only: how one person can sign in. Never includes a password or its hash. */
export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { user } = userSignInQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
    const [methods, state] = await Promise.all([signInMethods(), signInState(user)]);
    return NextResponse.json({ methods, hasPassword: state.passwordSince !== null, devices: state.devices.length });
  } catch (error) {
    return signInFailure(error);
  }
}

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { userId, action } = userSignInSchema.parse(await req.json());
    if (action === "clear") {
      await clearSignIn(userId, auth.user.id);
      return NextResponse.json({ ok: true });
    }
    const { token, hours } = await createAdminLink(userId, auth.user.id);
    return NextResponse.json({ link: `${trustedOrigin(req)}/login/reset#${token}`, hours });
  } catch (error) {
    return signInFailure(error);
  }
}

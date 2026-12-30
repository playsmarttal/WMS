import { connection, NextResponse } from "next/server";
import { signInMethods, signInState } from "@/domain/sign-in";
import { withAccount } from "@/lib/account-auth";
import { signInFailure } from "@/lib/session-response";

export async function GET(req: Request) {
  await connection();
  try {
    const { user } = await withAccount(req);
    const [methods, state] = await Promise.all([signInMethods(), signInState(user.id)]);
    return NextResponse.json({ methods, ...state });
  } catch (error) {
    return signInFailure(error);
  }
}

import { connection, NextResponse } from "next/server";
import { copyOnboarding, sendOnboarding } from "@/domain/onboarding";
import { he } from "@/i18n/he";
import { withUser } from "@/lib/api-auth";
import { trustedOrigin } from "@/lib/trusted-origin";
import { onboardingSchema, parseBody } from "@/lib/validators";

/** Emails the join instructions to a user, or returns them for the admin to pass on. */
export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const { userId, action } = parseBody(onboardingSchema, await req.json());
    const origin = trustedOrigin(req);
    if (action === "copy") return NextResponse.json({ text: await copyOnboarding(userId, origin, auth.user.id) });
    await sendOnboarding(userId, origin, auth.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = error instanceof Error && ([he.onboarding.noUser, he.onboarding.notSent] as string[]).includes(error.message);
    if (!known) console.error("join instructions failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: known ? (error as Error).message : he.onboarding.notSent }, { status: 400 });
  }
}

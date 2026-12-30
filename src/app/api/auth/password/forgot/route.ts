import { after, connection, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { requestPasswordLink, requireMethod } from "@/domain/sign-in";
import { sendPrivateEmail } from "@/lib/service-clients";
import { signInFailure } from "@/lib/session-response";
import { trustedOrigin } from "@/lib/trusted-origin";
import { passwordForgotSchema } from "@/lib/validators";

/** Always gives the same answer at the same speed, so it does not reveal who has an account. */
export async function POST(req: Request) {
  await connection();
  try {
    const { login } = passwordForgotSchema.parse(await req.json());
    await requireMethod("password");
    const origin = trustedOrigin(req);
    after(() => sendLink(login, origin));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return signInFailure(error);
  }
}

async function sendLink(login: string, origin: string) {
  try {
    const link = await requestPasswordLink(login);
    if (!link) return;
    const [sender] = await getDb().select().from(settings).where(eq(settings.key, "email_sender"));
    const { status } = await sendPrivateEmail({
      sender: sender?.value ?? "",
      to: link.email,
      subject: "קביעת סיסמה חדשה ל-PlaySmart WMS",
      body: [
        "ביקשתם לקבוע סיסמה חדשה. פתחו את הקישור:",
        // After a # the token is not sent to any server or written to its logs.
        `${origin}/login/reset#${link.token}`,
        `הקישור תקף ל־${link.minutes} דקות ועובד פעם אחת.`,
        "לא ביקשתם? אפשר להתעלם מההודעה. הסיסמה לא השתנתה.",
      ].join("\n\n"),
    });
    if (status !== "sent") console.error("password email was only simulated: check the sender address and email keys");
  } catch (error) {
    console.error("password email was not sent", error instanceof Error ? error.message : error);
  }
}

import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { settings, userDetails, users } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { createAdminLink, signInMethods } from "@/domain/sign-in";
import { createTelegramLink } from "@/domain/telegram-links";
import { he } from "@/i18n/he";
import { onboardingText } from "@/lib/onboarding-text";
import { sendPrivateEmail } from "@/lib/service-clients";

const TELEGRAM_HOURS = 7 * 24;

async function settingValues(...keys: string[]) {
  const rows = await getDb().select().from(settings).where(inArray(settings.key, keys));
  return new Map(rows.map((row) => [row.key, row.value]));
}

/** True when new users get the join instructions by themselves. */
export async function onboardingIsAutomatic() {
  return (await settingValues("onboarding_email")).get("onboarding_email") === "1";
}

/**
 * The join instructions of one user, with only the steps that work here now.
 * They hold personal links, so they are never logged or stored.
 */
async function instructions(userId: string, origin: string, actorId: string) {
  const [person] = await getDb()
    .select({ name: users.name, email: users.email, active: users.active, telegram: userDetails.telegram })
    .from(users)
    .leftJoin(userDetails, eq(userDetails.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  if (!person?.active) throw new Error(he.onboarding.noUser);
  const [methods, values] = await Promise.all([signInMethods(), settingValues("notify_telegram", "email_sender")]);
  const password = methods.password ? await createAdminLink(userId, actorId) : null;
  const telegram =
    values.get("notify_telegram") === "1" && !person.telegram
      ? await createTelegramLink({ userId, hours: TELEGRAM_HOURS })
      : null;
  return {
    email: person.email,
    sender: values.get("email_sender") ?? "",
    body: onboardingText({
      name: person.name,
      email: person.email,
      address: `${origin}/login`,
      password: password && { link: `${origin}/login/reset#${password.token}`, hours: password.hours },
      telegram: telegram && { link: telegram.link, days: TELEGRAM_HOURS / 24 },
    }),
  };
}

const record = (actorId: string, userId: string, action: "onboarding_sent" | "onboarding_copied", detail: string) =>
  recordAudit({ userId: actorId, action, entityType: "user", entityId: userId, detail });

export async function sendOnboarding(userId: string, origin: string, actorId: string) {
  const { email, sender, body } = await instructions(userId, origin, actorId);
  const { status } = await sendPrivateEmail({ sender, to: email, subject: he.onboarding.subject, body });
  if (status !== "sent") throw new Error(he.onboarding.notSent);
  await record(actorId, userId, "onboarding_sent", email);
}

/** The same text for the admin to pass on, for as long as email cannot be sent. */
export async function copyOnboarding(userId: string, origin: string, actorId: string) {
  const { email, body } = await instructions(userId, origin, actorId);
  await record(actorId, userId, "onboarding_copied", email);
  return body;
}

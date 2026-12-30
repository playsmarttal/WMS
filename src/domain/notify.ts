export const NOTIFY_CHANNELS = ["email", "telegram", "whatsapp"] as const;
export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number];

export function parseRecipientList(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function settingEnabled(value: string | null | undefined, fallback = true): boolean {
  if (value == null || value.trim() === "") return fallback;
  const normalized = value.trim().toLowerCase();
  return !["0", "false", "off", "no", "כבוי"].includes(normalized);
}

/** WhatsApp waits for a business account, so it stays off until someone turns it on. */
const ON_BY_DEFAULT: Record<NotifyChannel, boolean> = { email: true, telegram: true, whatsapp: false };

export function enabledNotifyChannels(settings: Record<string, string>): NotifyChannel[] {
  return NOTIFY_CHANNELS.filter((channel) =>
    settingEnabled(settings[`notify_${channel}`], ON_BY_DEFAULT[channel]),
  );
}

/** Settings that hold a recipient list, and the channel each list belongs to. */
export const RECIPIENT_SETTINGS: Record<string, NotifyChannel> = {
  gift_notice_recipients: "email",
  ops_notice_recipients: "email",
  telegram_chat_ids: "telegram",
  whatsapp_recipients: "whatsapp",
};

/** Settings shown together in the notifications card, not as cards of their own. */
export function isNotificationSetting(key: string): boolean {
  return key in RECIPIENT_SETTINGS || NOTIFY_CHANNELS.some((channel) => key === `notify_${channel}`);
}

const RECIPIENT_SHAPE: Record<NotifyChannel, RegExp> = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  telegram: /^(-?\d+|@[A-Za-z0-9_]{5,})$/,
  whatsapp: /^\+?[\d-]{7,20}$/,
};

/** Recipients that cannot belong to the channel, such as an email address on Telegram. */
export function invalidRecipients(channel: NotifyChannel, recipients: string[]): string[] {
  return recipients.filter((item) => !RECIPIENT_SHAPE[channel].test(item));
}

/** The alerts a person can choose. */
export const NOTICE_KINDS = ["gift_out_of_stock", "integration_failed", "password_request"] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

/** Only an admin can answer a password request, so only admins can receive one. */
export function kindsFor(roles: string[]): NoticeKind[] {
  return NOTICE_KINDS.filter((kind) => kind !== "password_request" || roles.includes("admin"));
}

export type NoticePerson = {
  userId: string;
  name: string;
  active: boolean;
  roles: string[];
  kinds: NoticeKind[];
  channels: NotifyChannel[];
  /** What the user's own details say. Telegram has none. */
  profile: Record<NotifyChannel, string>;
  /** Used instead of the user's own details, when not empty. */
  own: Record<NotifyChannel, string>;
};

export function addressOf(person: Pick<NoticePerson, "own" | "profile">, channel: NotifyChannel): string {
  return person.own[channel] || person.profile[channel];
}

/** Where one alert goes on one channel. A disabled user, or one who lost the role for it, gets nothing. */
export function peopleAddresses(people: NoticePerson[], kind: string, channel: NotifyChannel): string[] {
  return people
    .filter(
      (person) =>
        person.active &&
        person.channels.includes(channel) &&
        person.kinds.includes(kind as NoticeKind) &&
        kindsFor(person.roles).includes(kind as NoticeKind),
    )
    .map((person) => addressOf(person, channel))
    .filter(Boolean);
}

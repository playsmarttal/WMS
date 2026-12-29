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

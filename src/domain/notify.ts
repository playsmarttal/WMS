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

export function enabledNotifyChannels(settings: Record<string, string>): NotifyChannel[] {
  return NOTIFY_CHANNELS.filter((channel) => settingEnabled(settings[`notify_${channel}`], true));
}

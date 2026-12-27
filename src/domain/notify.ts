import nodemailer from "nodemailer";

export const NOTIFY_CHANNELS = ["email", "telegram", "whatsapp"] as const;
export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number];

export type ChannelMode = "live" | "simulated";

export type NotifyPayload = {
  kind: string;
  channel: NotifyChannel;
  recipients: string[];
  subject: string;
  body: string;
  sender: string;
};

const DEFAULT_RETRY_MS = 200;
const MAX_ATTEMPTS = 3;
const NOTIFY_TIMEOUT_MS = 8_000;
const PUBLIC_MAILBOX_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "example.com",
  "example.org",
  "example.net",
]);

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

/** Israeli local numbers become 972… so WhatsApp Cloud API can dial them. */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("972")) return digits;
  if (digits.startsWith("0")) return `972${digits.slice(1)}`;
  return digits;
}

export function senderDomain(sender: string): string | null {
  const match = sender.trim().toLowerCase().match(/@([^>\s]+)>?$/);
  return match?.[1] ?? null;
}

/** Resend accepts only a verified sending domain, not a public mailbox or .local address. */
export function canSendLiveResend(sender: string): boolean {
  const domain = senderDomain(sender);
  if (!domain) return false;
  if (domain.endsWith(".local") || domain.endsWith(".invalid") || domain.endsWith(".test")) return false;
  return !PUBLIC_MAILBOX_DOMAINS.has(domain);
}

export function isPermanentNotifyError(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes("not verified") ||
    text.includes("resend 403") ||
    text.includes("invalid `from`") ||
    text.includes("invalid from")
  );
}

export function channelMode(channel: NotifyChannel, env: NodeJS.ProcessEnv = process.env): ChannelMode {
  if (channel === "email") {
    return env.SMTP_HOST?.trim() || env.RESEND_API_KEY?.trim() ? "live" : "simulated";
  }
  if (channel === "telegram") {
    return env.TELEGRAM_BOT_TOKEN?.trim() ? "live" : "simulated";
  }
  return env.WHATSAPP_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim() ? "live" : "simulated";
}

export function injectedFailure(channel: NotifyChannel, env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.NOTIFY_FAIL ?? "").trim().toLowerCase();
  if (!raw) return false;
  if (raw === "1" || raw === "all") return true;
  return raw.split(/[,;\s]+/).includes(channel);
}

export function noticeText(subject: string, body: string): string {
  return body.trim() ? `${subject}\n${body}` : subject;
}

function retryDelayMs(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.NOTIFY_RETRY_MS ?? DEFAULT_RETRY_MS);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_RETRY_MS;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withNotifyRetry<T>(
  work: () => Promise<T>,
  options: { attempts?: number; delayMs?: number } = {},
): Promise<{ value: T; attempts: number }> {
  const attempts = options.attempts ?? MAX_ATTEMPTS;
  const delayMs = options.delayMs ?? retryDelayMs();
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const value = await work();
      return { value, attempts: attempt };
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (isPermanentNotifyError(message)) break;
      if (attempt < attempts && delayMs > 0) await sleep(delayMs * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function sendEmail(payload: NotifyPayload) {
  if (injectedFailure("email")) throw new Error("injected email failure");
  if (payload.recipients.length === 0) throw new Error("אין נמעני דואר");
  const mode = channelMode("email");
  if (mode === "simulated") return { mode, providerId: "simulated-email" };

  if (process.env.SMTP_HOST?.trim()) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "1",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
        : undefined,
      connectionTimeout: NOTIFY_TIMEOUT_MS,
      greetingTimeout: NOTIFY_TIMEOUT_MS,
      socketTimeout: NOTIFY_TIMEOUT_MS,
    });
    const info = await transporter.sendMail({
      from: payload.sender,
      to: payload.recipients.join(", "),
      subject: payload.subject,
      text: payload.body,
    });
    return { mode, providerId: String(info.messageId ?? "smtp") };
  }

  if (!canSendLiveResend(payload.sender)) {
    return { mode: "simulated" as const, providerId: "unverified-sender" };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: payload.sender,
      to: payload.recipients,
      subject: payload.subject,
      text: payload.body,
    }),
    signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Resend ${response.status}: ${await response.text()}`);
  }
  const json = (await response.json().catch(() => ({}))) as { id?: string };
  return { mode, providerId: json.id ?? "resend" };
}

async function sendTelegram(payload: NotifyPayload) {
  if (injectedFailure("telegram")) throw new Error("injected telegram failure");
  if (payload.recipients.length === 0) throw new Error("אין נמעני טלגרם");
  const mode = channelMode("telegram");
  if (mode === "simulated") return { mode, providerId: "simulated-telegram" };

  const token = process.env.TELEGRAM_BOT_TOKEN!.trim();
  const text = noticeText(payload.subject, payload.body);
  for (const chatId of payload.recipients) {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
    });
    const json = (await response.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    if (!response.ok || json.ok === false) {
      throw new Error(json.description ?? `Telegram ${response.status}`);
    }
  }
  return { mode, providerId: "telegram" };
}

async function sendWhatsApp(payload: NotifyPayload) {
  if (injectedFailure("whatsapp")) throw new Error("injected whatsapp failure");
  const phones = payload.recipients
    .map((item) => normalizeWhatsAppPhone(item))
    .filter((item): item is string => Boolean(item));
  if (phones.length === 0) throw new Error("אין נמעני וואטסאפ");
  const mode = channelMode("whatsapp");
  if (mode === "simulated") return { mode, providerId: "simulated-whatsapp" };

  const token = process.env.WHATSAPP_TOKEN!.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
  const text = noticeText(payload.subject, payload.body);
  for (const to of phones) {
    const response = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: text },
      }),
      signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`WhatsApp ${response.status}: ${await response.text()}`);
    }
  }
  return { mode, providerId: "whatsapp" };
}

export async function deliverChannel(payload: NotifyPayload) {
  if (payload.channel === "email") return sendEmail(payload);
  if (payload.channel === "telegram") return sendTelegram(payload);
  return sendWhatsApp(payload);
}

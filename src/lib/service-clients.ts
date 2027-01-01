import {
  channelsBaseUrl,
  notifyBaseUrl,
  serviceJson,
  shippingBaseUrl,
  type ShippingLabel,
} from "@playsmart/contract";

export async function drainNotify(fail?: string) {
  return serviceJson<{ processed: number }>(`${notifyBaseUrl()}/drain`, {
    method: "POST",
    body: JSON.stringify(fail ? { fail } : {}),
  });
}

export async function notifyChannelStatus() {
  try {
    return await serviceJson<{
      channels: Array<{ channel: string; mode: "live" | "simulated" }>;
    }>(`${notifyBaseUrl()}/status`);
  } catch {
    return {
      channels: [
        { channel: "email", mode: "simulated" as const },
        { channel: "telegram", mode: "simulated" as const },
        { channel: "whatsapp", mode: "simulated" as const },
      ],
    };
  }
}

/** The bot behind the token in the notify service, or null when there is none. */
export async function telegramBotName(): Promise<string | null> {
  try {
    return (await serviceJson<{ username: string | null }>(`${notifyBaseUrl()}/telegram/bot`)).username;
  } catch {
    return null;
  }
}

export async function findTelegramChat(code: string) {
  return (
    await serviceJson<{ chat: { id: string; name: string } | null }>(`${notifyBaseUrl()}/telegram/find`, {
      method: "POST",
      body: JSON.stringify({ code }),
    })
  ).chat;
}

/**
 * Sends one email without saving its text. For sign-in links: anything sent the
 * normal way is kept and shown on the notices screen.
 */
export async function sendPrivateEmail(payload: { sender: string; to: string; subject: string; body: string }) {
  return serviceJson<{ status: "sent" | "simulated" }>(`${notifyBaseUrl()}/send-private`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function replayNotify(payload: unknown) {
  return serviceJson<{ status: string; error?: string | null }>(`${notifyBaseUrl()}/replay`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function drainChannels() {
  return serviceJson<{ processed: number }>(`${channelsBaseUrl()}/drain`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function requestShippingLabel(packTaskId: string, fail?: boolean): Promise<ShippingLabel> {
  return serviceJson<ShippingLabel>(`${shippingBaseUrl()}/labels`, {
    method: "POST",
    body: JSON.stringify({ packTaskId, fail: Boolean(fail) }),
    // Long enough for a sleeping service to start, short enough not to hang the packer.
    signal: AbortSignal.timeout(60_000),
  });
}

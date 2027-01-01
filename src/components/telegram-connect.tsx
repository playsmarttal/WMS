"use client";

import { useState } from "react";
import { Banner, Button, Ltr } from "@/components/ui";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";

type Invite = { bot: string; code: string; link: string; groupLink: string };

/**
 * Telegram gives no way to find a person by phone number. So the person opens a
 * link to the warehouse bot and presses Start, and the bot tells us their ID.
 */
export function TelegramConnect({
  group = false,
  userId,
  onFound,
}: {
  group?: boolean;
  /** With it, the ID is also saved on the user without another step. */
  userId?: string;
  onFound: (id: string) => void;
}) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [note, setNote] = useState<{ tone: "danger" | "success" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNote(null);
    try {
      await work();
    } catch (cause) {
      setNote({ tone: "danger", text: messageOf(cause) });
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      const res = await fetch(`/api/users/telegram${userId ? `?user=${userId}` : ""}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      setInvite(data);
    });

  const check = () =>
    run(async () => {
      const { chat } = await sendJson<{ chat: { id: string; name: string } | null }>("/api/users/telegram", {
        code: invite?.code,
      });
      if (!chat) return setNote({ tone: "info", text: he.users.telegramNotYet });
      onFound(chat.id);
      setInvite(null);
      setNote({ tone: "success", text: he.users.telegramFound(chat.name) });
    });

  return (
    <div className="grid justify-items-start gap-2">
      {!invite ? (
        <Button tone="secondary" disabled={busy} onClick={() => void start()}>
          {he.users.telegramConnect}
        </Button>
      ) : (
        <div className="grid justify-items-start gap-2 rounded-xl border border-[var(--border)] p-3">
          <p className="text-sm">{group ? he.users.telegramStepsGroup : he.users.telegramSteps}</p>
          <a
            className="break-all text-sm underline"
            href={group ? invite.groupLink : invite.link}
            target="_blank"
            rel="noreferrer"
          >
            <Ltr>{group ? invite.groupLink : invite.link}</Ltr>
          </a>
          <div className="flex flex-wrap gap-2">
            <Button
              tone="secondary"
              onClick={() =>
                void navigator.clipboard
                  .writeText(group ? invite.groupLink : invite.link)
                  .then(() => setNote({ tone: "success", text: he.users.telegramCopied }))
                  .catch(() => undefined)
              }
            >
              {he.users.telegramCopy}
            </Button>
            <Button disabled={busy} onClick={() => void check()}>
              {he.users.telegramCheck}
            </Button>
          </div>
        </div>
      )}
      {note && <Banner tone={note.tone}>{note.text}</Banner>}
    </div>
  );
}

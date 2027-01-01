"use client";

import { useState } from "react";
import { EditRecipientsLink } from "@/components/edit-recipients-link";
import { Banner, Button, Field, TextInput } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import type { NoticeKind } from "@/domain/notify";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

export type NoticeChannel = {
  channel: string;
  enabled: boolean;
  mode: string;
  recipients: Array<{ name: string; address: string; kinds: NoticeKind[] }>;
};

export function channelName(channel: string) {
  if (channel === "telegram") return he.mvp.channelTelegram;
  if (channel === "whatsapp") return he.mvp.channelWhatsApp;
  return he.mvp.channelEmail;
}

/** Sends one test to the chosen channels and recipients. The saved defaults only prefill it. */
export function TestNoticeForm({ channels, onSent }: { channels: NoticeChannel[]; onSent: () => Promise<void> }) {
  const { toast } = useFeedback();
  const on = channels.filter((row) => row.enabled);
  const [chosen, setChosen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(on.map((row) => [row.channel, true])),
  );
  const [recipients, setRecipients] = useState<Record<string, string>>(() =>
    Object.fromEntries(on.map((row) => [row.channel, row.recipients.map((person) => person.address).filter(Boolean).join(", ")])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const targets = Object.fromEntries(
        on.filter((row) => chosen[row.channel]).map((row) => [row.channel, recipients[row.channel] ?? ""]),
      );
      const res = await fetch("/api/mvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sendTestNotice", targets }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? he.common.error);
      toast(he.mvp.testNoticeQueued, "success");
      await onSent();
    } catch (err) {
      setError(humanError(err instanceof Error ? err.message : he.common.error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <p className="page-sub">{on.length > 0 ? he.mvp.testNoticeHint : he.mvp.testNoticeNoneOn}</p>
      {error && <Banner tone="danger">{error}</Banner>}
      {on.map((row) => (
        <fieldset key={row.channel} className="rounded-xl border border-[var(--border)] p-3">
          <label className="flex min-h-11 items-center gap-3 font-bold">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={chosen[row.channel] ?? false}
              onChange={(event) =>
                setChosen((current) => ({ ...current, [row.channel]: event.target.checked }))
              }
            />
            {channelName(row.channel)}
            <span className="page-sub">
              {row.mode === "live" ? he.mvp.channelLive : he.mvp.channelSimulated}
            </span>
          </label>
          {chosen[row.channel] && (
            <Field label={he.mvp.recipients}>
              <TextInput
                dir="ltr"
                value={recipients[row.channel] ?? ""}
                onChange={(event) =>
                  setRecipients((current) => ({ ...current, [row.channel]: event.target.value }))
                }
              />
            </Field>
          )}
        </fieldset>
      ))}
      {on.length > 0 && (
        <Button type="submit" disabled={busy}>
          {busy ? he.common.waiting : he.mvp.sendTestNotice}
        </Button>
      )}
      <EditRecipientsLink className="text-sm font-bold text-[var(--info)] underline">
        {he.mvp.testNoticeDefaults}
      </EditRecipientsLink>
    </form>
  );
}

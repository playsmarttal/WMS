"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { NoticePeople } from "@/components/notice-people";
import { Banner, Button, TextInput } from "@/components/ui";
import { channelName } from "@/components/test-notice-form";
import {
  enabledNotifyChannels,
  invalidRecipients,
  NOTIFY_CHANNELS,
  parseRecipientList,
  RECIPIENT_SETTINGS,
  type NotifyChannel,
} from "@/domain/notify";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

type SettingRow = { key: string; value: string; name: string; description: string };

const PLACEHOLDER: Record<NotifyChannel, string> = {
  email: "name@example.com",
  telegram: "123456789",
  whatsapp: "0501234567",
};

async function postSetting(key: string, value: string) {
  const res = await fetch("/api/mvp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "saveSetting", key, value }),
  });
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  throw new Error(humanError(body.error ?? he.common.error));
}

/** One list of channels to switch on, with the recipients of each chosen channel below it. */
export function NotificationSettings({ rows }: { rows: SettingRow[] }) {
  const [on, setOn] = useState<NotifyChannel[]>(() =>
    enabledNotifyChannels(Object.fromEntries(rows.map((row) => [row.key, row.value]))),
  );
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Saves run one after another, so the last choice is the one that stays.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const picker = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  // The card appears after the settings load, too late for the browser to find the link's target.
  useEffect(() => {
    if (window.location.hash === "#notifications") card.current?.scrollIntoView();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!picker.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  /** Shows the choice at once, and takes it back if saving fails. */
  function toggle(channel: NotifyChannel, checked: boolean) {
    const show = (wanted: boolean) =>
      setOn((current) => NOTIFY_CHANNELS.filter((item) => (item === channel ? wanted : current.includes(item))));
    setError(null);
    show(checked);
    queue.current = queue.current.then(async () => {
      try {
        await postSetting(`notify_${channel}`, checked ? "1" : "0");
      } catch (err) {
        show(!checked);
        setError(err instanceof Error ? err.message : he.common.error);
      }
    });
  }

  return (
    <section ref={card} id="notifications" className="catalog-row notification-settings">
      <div>
        <h2 className="text-base font-bold">{he.mvp.notificationsTitle}</h2>
        <p className="page-sub">{he.mvp.notificationsHint}</p>
      </div>
      {error && <Banner tone="danger">{error}</Banner>}
      <div ref={picker} className="relative max-w-md">
        <button
          ref={trigger}
          type="button"
          className="field flex items-center justify-between gap-3 text-start"
          aria-expanded={open}
          aria-controls="notification-channels"
          onClick={() => setOpen((current) => !current)}
        >
          <span>{on.length > 0 ? on.map(channelName).join(", ") : he.mvp.notificationsNone}</span>
          <Icon name={open ? "up" : "down"} size={18} />
        </button>
        {open && (
          <div id="notification-channels" role="group" aria-label={he.mvp.notifyChannels} className="check-menu">
            {NOTIFY_CHANNELS.map((channel) => (
              <label key={channel} className="flex min-h-11 items-center gap-3 px-3 font-medium">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={on.includes(channel)}
                  onChange={(event) => toggle(channel, event.target.checked)}
                />
                {channelName(channel)}
              </label>
            ))}
          </div>
        )}
      </div>
      <NoticePeople channelsOn={on} />
      {on.length > 0 && (
        <details className="grid gap-3">
          <summary className="min-h-11 cursor-pointer py-2 font-bold">{he.alerts.extra}</summary>
          <p className="page-sub mb-3">{he.alerts.extraHint}</p>
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {on.flatMap((channel) =>
            rows
              .filter((row) => RECIPIENT_SETTINGS[row.key] === channel)
              .map((row) => <RecipientFields key={row.key} channel={channel} row={row} />),
          )}
        </div>
        </details>
      )}
    </section>
  );
}

type Entry = { id: number; value: string };

function RecipientFields({ channel, row }: { channel: NotifyChannel; row: SettingRow }) {
  const [entries, setEntries] = useState<Entry[]>(() =>
    parseRecipientList(row.value).map((value, id) => ({ id, value })),
  );
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(entries.length);
  const saved = useRef(entries.map((entry) => entry.value).join(", "));
  // Saves run one after another, so an older list never overwrites a newer one.
  const queue = useRef<Promise<void>>(Promise.resolve());

  function save(list: Entry[]) {
    const recipients = [...new Set(list.flatMap((entry) => parseRecipientList(entry.value)))];
    const wrong = invalidRecipients(channel, recipients);
    if (wrong.length > 0) {
      setState("idle");
      setError(he.mvp.testNoticeBadRecipient.replace("{value}", `\u2066${wrong[0]}\u2069`));
      return;
    }
    setError(null);
    const value = recipients.join(", ");
    queue.current = queue.current.then(async () => {
      if (value === saved.current) return;
      setState("saving");
      try {
        await postSetting(row.key, value);
        saved.current = value;
        setState("saved");
      } catch (err) {
        setState("idle");
        setError(err instanceof Error ? err.message : he.common.error);
      }
    });
  }

  function remove(id: number) {
    const next = entries.filter((entry) => entry.id !== id);
    setEntries(next);
    save(next);
  }

  return (
    <div role="group" aria-label={row.name} className="grid gap-2 rounded-xl border border-[var(--border)] p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold">{row.name}</h3>
          <p className="page-sub">{row.description}</p>
        </div>
        <Button
          tone="secondary"
          icon="plus"
          aria-label={`${he.mvp.addRecipient}: ${row.name}`}
          title={he.mvp.addRecipient}
          onClick={() => setEntries((current) => [...current, { id: nextId.current++, value: "" }])}
        />
      </div>
      {entries.length === 0 && <p className="page-sub">{he.mvp.noRecipientsYet}</p>}
      {entries.map((entry) => (
        <div key={entry.id} className="flex items-center gap-2">
          <TextInput
            dir="ltr"
            inputMode={channel === "email" ? "email" : channel === "whatsapp" ? "tel" : "text"}
            autoCapitalize="none"
            spellCheck={false}
            aria-label={`${row.name}: ${he.mvp.recipient}`}
            placeholder={PLACEHOLDER[channel]}
            autoFocus={entry.value === ""}
            value={entry.value}
            onChange={(event) => {
              const value = event.target.value;
              setState("idle");
              setEntries((current) => current.map((item) => (item.id === entry.id ? { ...item, value } : item)));
            }}
            onBlur={() => save(entries)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
          <Button
            tone="secondary"
            icon="close"
            aria-label={`${he.mvp.removeRecipient} ${entry.value}`.trim()}
            title={he.mvp.removeRecipient}
            onClick={() => remove(entry.id)}
          />
        </div>
      ))}
      {error && <Banner tone="danger">{error}</Banner>}
      <p role="status" className="page-sub">
        {state === "saving" ? he.mvp.recipientsSaving : state === "saved" ? he.mvp.recipientsSaved : ""}
      </p>
    </div>
  );
}

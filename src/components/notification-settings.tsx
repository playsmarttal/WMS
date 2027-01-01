"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { NoticePeople } from "@/components/notice-people";
import { Banner } from "@/components/ui";
import { channelName } from "@/components/test-notice-form";
import {
  enabledNotifyChannels,
  NOTIFY_CHANNELS,
  type NotifyChannel,
} from "@/domain/notify";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

type SettingRow = { key: string; value: string; name: string; description: string };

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

/** One list of channels to switch on, and the people who get alerts on them. */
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
    </section>
  );
}

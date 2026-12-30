"use client";

import { useState } from "react";
import { LoadError } from "@/components/load-error";
import { Badge, Banner, Button, Field, Select, TextInput } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import {
  addressOf,
  kindsFor,
  NOTIFY_CHANNELS,
  type NoticeKind,
  type NoticePerson,
  type NotifyChannel,
} from "@/domain/notify";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { useLoaded } from "@/lib/use-loaded";

type Directory = { people: NoticePerson[]; others: NoticePerson[] };

async function send(method: "POST" | "DELETE", body: unknown): Promise<Directory> {
  const res = await fetch("/api/notice-people", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(humanError(data.error ?? he.common.error));
  return data;
}

/** Which user gets which alerts, and on which channels. */
export function NoticePeople({ channelsOn }: { channelsOn: NotifyChannel[] }) {
  const { toast } = useFeedback();
  const loaded = useLoaded<Directory>("/api/notice-people");
  const [changed, setChanged] = useState<Directory | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const directory = changed ?? loaded.data;
  if (loaded.error) return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  if (!directory) return <p className="page-sub">{he.common.loading}</p>;
  const added = directory.others.find((person) => person.userId === editing);

  function finish(next: Directory, text: string) {
    setChanged(next);
    setEditing(null);
    toast(text, "success");
  }

  return (
    <section className="grid gap-3" aria-labelledby="notice-people-title">
      <div>
        <h3 id="notice-people-title" className="font-bold">{he.alerts.title}</h3>
        <p className="page-sub">{he.alerts.hint}</p>
      </div>
      {directory.people.length === 0 && !added && <p className="page-sub">{he.alerts.none}</p>}
      {directory.people.map((person) =>
        editing === person.userId ? (
          <PersonForm
            key={person.userId}
            person={person}
            saved
            channelsOn={channelsOn}
            onDone={finish}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <div
            key={person.userId}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
          >
            <div className="min-w-0">
              <p className="font-bold">
                {person.name} {!person.active && <Badge tone="warning">{he.alerts.disabled}</Badge>}
              </p>
              <p className="page-sub">
                {person.kinds.map((kind) => he.alerts.kinds[kind]).join(", ") || "—"}
                {" · "}
                {person.channels.map((channel) => he.alerts.channels[channel]).join(", ") || "—"}
              </p>
            </div>
            <Button
              tone="secondary"
              aria-label={`${he.users.manage}: ${person.name}`}
              onClick={() => setEditing(person.userId)}
            >
              {he.users.manage}
            </Button>
          </div>
        ),
      )}
      {added ? (
        <PersonForm
          key={added.userId}
          person={added}
          channelsOn={channelsOn}
          onDone={finish}
          onCancel={() => setEditing(null)}
        />
      ) : (
        directory.others.length > 0 && (
          <div className="max-w-md">
            <Field label={he.alerts.add}>
              <Select value="" onChange={(event) => setEditing(event.target.value || null)}>
                <option value="">{he.alerts.pick}</option>
                {directory.others.map((person) => (
                  <option key={person.userId} value={person.userId}>
                    {person.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )
      )}
    </section>
  );
}

function PersonForm({
  person,
  saved = false,
  channelsOn,
  onDone,
  onCancel,
}: {
  person: NoticePerson;
  saved?: boolean;
  channelsOn: NotifyChannel[];
  onDone: (next: Directory, text: string) => void;
  onCancel: () => void;
}) {
  const [kinds, setKinds] = useState<NoticeKind[]>(person.kinds);
  const [channels, setChannels] = useState<NotifyChannel[]>(person.channels);
  const [address, setAddress] = useState<Record<NotifyChannel, string>>(() => ({
    email: addressOf(person, "email"),
    telegram: addressOf(person, "telegram"),
    whatsapp: addressOf(person, "whatsapp"),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<Directory>, text: string) {
    setBusy(true);
    setError(null);
    try {
      onDone(await work(), text);
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : he.common.error);
    }
  }

  const flip = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((row) => row !== item));

  return (
    <form
      className="grid gap-4 rounded-xl border border-[var(--border)] p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void run(
          () => send("POST", { userId: person.userId, kinds, channels, own: address }),
          he.alerts.saved,
        );
      }}
    >
      <p className="font-bold">{person.name}</p>
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-sm font-bold">{he.alerts.kindsTitle}</legend>
        {kindsFor(person.roles).map((kind) => (
          <label key={kind} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={kinds.includes(kind)}
              onChange={(event) => setKinds((list) => flip(list, kind, event.target.checked))}
            />
            {he.alerts.kinds[kind]}
          </label>
        ))}
      </fieldset>
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-sm font-bold">{he.alerts.channelsTitle}</legend>
        {NOTIFY_CHANNELS.map((channel) => (
          <div key={channel} className="grid gap-2">
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={channels.includes(channel)}
                onChange={(event) => setChannels((list) => flip(list, channel, event.target.checked))}
              />
              {he.alerts.channels[channel]}
            </label>
            {channels.includes(channel) && (
              <div className="mb-2 grid max-w-md gap-2 ps-8">
                <Field label={he.alerts.address[channel]}>
                  <TextInput
                    dir="ltr"
                    required
                    inputMode={channel === "email" ? "email" : channel === "whatsapp" ? "tel" : "text"}
                    autoCapitalize="none"
                    spellCheck={false}
                    value={address[channel]}
                    onChange={(event) => {
                      const value = event.target.value;
                      setAddress((current) => ({ ...current, [channel]: value }));
                    }}
                  />
                </Field>
                <p className="page-sub">
                  {!person.profile[channel]
                    ? channel === "telegram" && he.alerts.telegramHelp
                    : address[channel].trim() === person.profile[channel]
                      ? he.alerts.followsUser
                      : he.alerts.ownAddress}
                </p>
                {person.profile[channel] && address[channel].trim() !== person.profile[channel] && (
                  <Button
                    tone="secondary"
                    className="justify-self-start"
                    onClick={() => setAddress((current) => ({ ...current, [channel]: person.profile[channel] }))}
                  >
                    {he.alerts.useProfile}
                  </Button>
                )}
                {!channelsOn.includes(channel) && <Banner tone="warning">{he.alerts.channelOff}</Banner>}
              </div>
            )}
          </div>
        ))}
      </fieldset>
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {he.alerts.save}
        </Button>
        <Button tone="secondary" disabled={busy} onClick={onCancel}>
          {he.alerts.cancel}
        </Button>
        {saved && (
          <Button
            tone="danger"
            disabled={busy}
            onClick={() => void run(() => send("DELETE", { userId: person.userId }), he.alerts.removed)}
          >
            {he.alerts.remove}
          </Button>
        )}
      </div>
    </form>
  );
}

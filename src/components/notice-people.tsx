"use client";

import { useState } from "react";
import { LoadError } from "@/components/load-error";
import { Overlay } from "@/components/overlay";
import { TelegramConnect } from "@/components/telegram-connect";
import { Badge, Banner, Button, Chip, Field, Select, TextInput } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { addressOf, kindsFor, type NoticeKind, type NoticePerson, type NotifyChannel } from "@/domain/notify";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";
import { useLoaded } from "@/lib/use-loaded";

const text = he.alerts;
const URL = "/api/notice-people";

type Directory = { people: NoticePerson[]; others: NoticePerson[] };

const NEW_CONTACT: NoticePerson = {
  id: "",
  contact: true,
  name: "",
  active: true,
  roles: [],
  kinds: [],
  channels: [],
  profile: { email: "", telegram: "", whatsapp: "" },
  own: { email: "", telegram: "", whatsapp: "" },
};

/** Who gets which alerts, and on which channels. Only the channels that are switched on are offered. */
export function NoticePeople({ channelsOn }: { channelsOn: NotifyChannel[] }) {
  const { toast } = useFeedback();
  const loaded = useLoaded<Directory>(URL);
  const [changed, setChanged] = useState<Directory | null>(null);
  const [open, setOpen] = useState<NoticePerson | "add" | null>(null);
  const directory = changed ?? loaded.data;
  if (loaded.error) return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  if (!directory) return <p className="page-sub">{he.common.loading}</p>;

  function finish(next: Directory, done: string) {
    setChanged(next);
    setOpen(null);
    toast(done, "success");
  }

  return (
    <section className="grid gap-3" aria-labelledby="notice-people-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="notice-people-title" className="font-bold">{text.title}</h3>
          <p className="page-sub">{text.hint}</p>
        </div>
        <Button icon="plus" disabled={channelsOn.length === 0} onClick={() => setOpen("add")}>
          {text.add}
        </Button>
      </div>
      {directory.people.length === 0 && <p className="page-sub">{text.none}</p>}
      {directory.people.map((person) => (
        <div
          key={person.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
        >
          <div className="min-w-0">
            <p className="font-bold">
              {person.name} {person.contact && <Badge>{text.contact}</Badge>}{" "}
              {!person.active && <Badge tone="warning">{text.disabled}</Badge>}
            </p>
            <p className="page-sub">
              {person.kinds.map((kind) => text.kinds[kind]).join(", ") || "—"}
              {" · "}
              {person.channels
                .filter((channel) => channelsOn.includes(channel))
                .map((channel) => text.channels[channel])
                .join(", ") || "—"}
            </p>
          </div>
          <Button tone="secondary" aria-label={`${he.users.manage}: ${person.name}`} onClick={() => setOpen(person)}>
            {he.users.manage}
          </Button>
        </div>
      ))}
      {open && (
        <Overlay title={open === "add" ? text.add : open.name} onClose={() => setOpen(null)}>
          {open === "add" ? (
            <AddPerson others={directory.others} channelsOn={channelsOn} onDone={finish} />
          ) : (
            <PersonForm person={open} channelsOn={channelsOn} onDone={finish} />
          )}
        </Overlay>
      )}
    </section>
  );
}

type FormProps = { channelsOn: NotifyChannel[]; onDone: (next: Directory, done: string) => void };

function AddPerson({ others, ...form }: FormProps & { others: NoticePerson[] }) {
  const [contact, setContact] = useState(false);
  const [userId, setUserId] = useState("");
  const user = others.find((person) => person.id === userId);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Chip active={!contact} onClick={() => setContact(false)}>{text.pickUser}</Chip>
        <Chip active={contact} onClick={() => setContact(true)}>{text.pickContact}</Chip>
      </div>
      {contact ? (
        <PersonForm key="contact" person={NEW_CONTACT} {...form} />
      ) : (
        <>
          <Field label={text.user}>
            <Select value={userId} onChange={(event) => setUserId(event.target.value)}>
              <option value="">{others.length > 0 ? text.pick : text.allAdded}</option>
              {others.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </Select>
          </Field>
          {user && <PersonForm key={user.id} person={user} {...form} />}
        </>
      )}
    </div>
  );
}

const flip = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((row) => row !== item));

function PersonForm({ person, channelsOn, onDone }: FormProps & { person: NoticePerson }) {
  const [name, setName] = useState(person.name);
  const [kinds, setKinds] = useState<NoticeKind[]>(person.kinds);
  const [channels, setChannels] = useState<NotifyChannel[]>(person.channels);
  const [address, setAddress] = useState<Record<NotifyChannel, string>>(() => ({
    email: addressOf(person, "email"),
    telegram: addressOf(person, "telegram"),
    whatsapp: addressOf(person, "whatsapp"),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = person.kinds.length > 0 || person.channels.length > 0;

  async function run(body: unknown, method: string, done: string) {
    setBusy(true);
    setError(null);
    try {
      onDone(await sendJson<Directory>(URL, body, method), done);
    } catch (cause) {
      setBusy(false);
      setError(messageOf(cause));
    }
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void run(
          { id: person.id || undefined, contact: person.contact, name, kinds, channels, own: address },
          "POST",
          text.saved,
        );
      }}
    >
      {person.contact && (
        <Field label={text.contactName}>
          <TextInput required value={name} placeholder={text.contactHint} onChange={(event) => setName(event.target.value)} />
        </Field>
      )}
      <fieldset>
        <legend className="text-sm font-medium">{text.kindsTitle}</legend>
        <div className="role-options">
          {kindsFor(person.roles).map((kind) => (
            <label key={kind}>
              <input
                type="checkbox"
                checked={kinds.includes(kind)}
                onChange={(event) => setKinds((list) => flip(list, kind, event.target.checked))}
              />
              {text.kinds[kind]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">{text.channelsTitle}</legend>
        {channelsOn.map((channel) => {
          const on = channels.includes(channel);
          const profile = person.profile[channel];
          const changed = Boolean(profile) && address[channel].trim() !== profile;
          return (
            <div key={channel} className="grid gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex min-h-11 w-28 items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={on}
                    onChange={(event) => setChannels((list) => flip(list, channel, event.target.checked))}
                  />
                  {text.channels[channel]}
                </label>
                <TextInput
                  dir="ltr"
                  className="min-w-40 flex-1"
                  aria-label={text.address[channel]}
                  placeholder={text.address[channel]}
                  required={on}
                  disabled={!on}
                  inputMode={channel === "email" ? "email" : channel === "whatsapp" ? "tel" : "text"}
                  autoCapitalize="none"
                  spellCheck={false}
                  value={address[channel]}
                  onChange={(event) => {
                    const value = event.target.value;
                    setAddress((current) => ({ ...current, [channel]: value }));
                  }}
                />
              </div>
              {on && changed && (
                <p className="page-sub">
                  {text.ownAddress}{" "}
                  <button
                    type="button"
                    className="font-bold underline"
                    onClick={() => setAddress((current) => ({ ...current, [channel]: profile }))}
                  >
                    {text.useProfile}
                  </button>
                </p>
              )}
              {on && channel === "telegram" && !address.telegram && (
                <TelegramConnect
                  group={person.contact}
                  userId={person.contact ? undefined : person.id}
                  onFound={(id) => setAddress((current) => ({ ...current, telegram: id }))}
                />
              )}
            </div>
          );
        })}
      </fieldset>
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{text.save}</Button>
        {saved && (
          <Button
            tone="danger"
            disabled={busy}
            onClick={() => void run({ id: person.id, contact: person.contact }, "DELETE", text.removed)}
          >
            {text.remove}
          </Button>
        )}
      </div>
    </form>
  );
}

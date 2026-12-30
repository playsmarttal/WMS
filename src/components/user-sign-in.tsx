"use client";

import { useState } from "react";
import { FormError } from "@/components/sign-in-frame";
import { Badge, Button } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";
import { useLoaded } from "@/lib/use-loaded";

const text = he.users;

type State = { methods: { password: boolean; passkey: boolean }; hasPassword: boolean; devices: number };

/** For admins: how a user can sign in, a link to set a password, and a full reset. */
export function UserSignIn({ userId, active, isSelf }: { userId: string; active: boolean; isSelf: boolean }) {
  const { confirm, toast } = useFeedback();
  const { data, reload } = useLoaded<State>(`/api/users/sign-in?user=${userId}`);
  const [link, setLink] = useState<{ link: string; hours: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data) return null;
  const used = data.hasPassword || data.devices > 0;
  if (!data.methods.password && !data.methods.passkey && !used) return null;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    const ok = await confirm({
      title: text.clearTitle,
      body: text.clearBody,
      confirmLabel: text.clearSignIn,
      danger: true,
    });
    if (!ok) return;
    await run(async () => {
      await sendJson("/api/users/sign-in", { userId, action: "clear" });
      setLink(null);
      toast(text.cleared, "success");
      reload();
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.link);
      toast(text.linkCopied, "success");
    } catch {
      setError(text.copyFailed);
    }
  }

  return (
    <section className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{text.signIn}</h3>
        <Badge tone={data.hasPassword ? "success" : "neutral"}>
          {data.hasPassword ? text.hasPassword : text.noPassword}
        </Badge>
        {data.devices > 0 && <Badge tone="success">{text.devices(data.devices)}</Badge>}
      </div>
      <FormError message={error} />
      {link && (
        <div className="flex flex-col gap-2">
          <p>{text.linkReady(link.hours)}</p>
          <input
            className="field"
            dir="ltr"
            readOnly
            aria-label={text.makeLink}
            value={link.link}
            onFocus={(event) => event.target.select()}
          />
          <Button className="self-start" onClick={() => void copy()}>{text.copyLink}</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {data.methods.password && active && (
          <Button
            tone="secondary"
            icon="key"
            disabled={busy}
            onClick={() =>
              void run(async () => setLink(await sendJson("/api/users/sign-in", { userId, action: "link" })))
            }
          >
            {text.makeLink}
          </Button>
        )}
        {used && !isSelf && (
          <Button tone="danger" disabled={busy} onClick={() => void clear()}>{text.clearSignIn}</Button>
        )}
      </div>
    </section>
  );
}

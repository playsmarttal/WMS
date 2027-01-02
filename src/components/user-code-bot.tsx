"use client";

import { useEffect, useState } from "react";
import { FormError } from "@/components/sign-in-frame";
import { Field, Select } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";

const text = he.codeBot;

/** For admins: what one user may do through the Claude bot. Hidden where the bot does not run. */
export function UserCodeBot({ userId }: { userId: string }) {
  const { toast } = useFeedback();
  const [level, setLevel] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let open = true;
    fetch(`/api/users/code-bot?user=${userId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { on: boolean; level: number } | null) => {
        if (open && data?.on) setLevel(data.level);
      })
      .catch(() => undefined);
    return () => {
      open = false;
    };
  }, [userId]);

  if (level === null) return null;

  async function save(next: number) {
    setBusy(true);
    setError(null);
    try {
      await sendJson("/api/users/code-bot", { userId, level: next });
      setLevel(next);
      toast(text.saved, "success");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
      <div>
        <h3 className="font-bold">{text.title}</h3>
        <p className="page-sub">{text.hint}</p>
      </div>
      <FormError message={error} />
      <Field label={text.level}>
        <Select value={level} disabled={busy} onChange={(event) => void save(Number(event.target.value))}>
          {text.levels.map((name, index) => (
            <option key={name} value={index}>{name}</option>
          ))}
        </Select>
      </Field>
    </section>
  );
}

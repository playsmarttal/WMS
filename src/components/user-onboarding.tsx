"use client";

import { useState } from "react";
import { FormError } from "@/components/sign-in-frame";
import { Button } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";

const text = he.onboarding;

/** For admins: the first steps of one user, by email or as text to pass on. */
export function UserOnboarding({ userId }: { userId: string }) {
  const { toast } = useFeedback();
  const [body, setBody] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const send = () =>
    run(async () => {
      await sendJson("/api/users/onboarding", { userId, action: "send" });
      toast(text.sent, "success");
    });

  const show = () =>
    run(async () => {
      setBody((await sendJson<{ text: string }>("/api/users/onboarding", { userId, action: "copy" })).text);
    });

  return (
    <section className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
      <div>
        <h3 className="font-bold">{text.title}</h3>
        <p className="page-sub">{text.hint}</p>
      </div>
      <FormError message={error} />
      {body && (
        <>
          <textarea
            className="field"
            rows={10}
            readOnly
            aria-label={text.title}
            value={body}
            onFocus={(event) => event.target.select()}
          />
          <Button
            className="self-start"
            onClick={() =>
              void navigator.clipboard
                .writeText(body)
                .then(() => toast(text.copied, "success"))
                .catch(() => setError(he.users.copyFailed))
            }
          >
            {text.copy}
          </Button>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button tone="secondary" disabled={busy} onClick={() => void send()}>{text.send}</Button>
        <Button tone="secondary" disabled={busy} onClick={() => void show()}>{text.show}</Button>
      </div>
    </section>
  );
}

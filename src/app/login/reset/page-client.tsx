"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PasswordInput } from "@/components/password-input";
import { FormError, SignInFrame } from "@/components/sign-in-frame";
import { Button } from "@/components/ui";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";

const text = he.login;

export default function ResetPage() {
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [state, setState] = useState<"form" | "busy" | "done">("form");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // The token is after the #, so it never reaches a server log or another site.
    const token = window.location.hash.slice(1);
    if (!token) return setError(text.linkMissing);
    if (next !== again) return setError(text.mismatch);
    setState("busy");
    setError(null);
    try {
      await sendJson("/api/auth/password/reset", { token, password: next });
      window.history.replaceState(null, "", window.location.pathname);
      setNext("");
      setAgain("");
      setState("done");
    } catch (cause) {
      setError(messageOf(cause));
      setState("form");
    }
  }

  return (
    <SignInFrame title={text.forgotTitle}>
      <FormError message={error} />
      {state === "done" ? (
        <p role="status" className="banner banner-success">{text.saved}</p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <PasswordInput
            label={text.newPassword}
            hint={text.passwordHint}
            required
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
          <PasswordInput
            label={text.repeatPassword}
            required
            autoComplete="new-password"
            value={again}
            onChange={(event) => setAgain(event.target.value)}
          />
          <Button type="submit" disabled={state === "busy"}>{text.save}</Button>
        </form>
      )}
      <Link className="btn btn-secondary" href="/login">{text.back}</Link>
    </SignInFrame>
  );
}

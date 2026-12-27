"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useSession } from "@/components/session-context";
import { he } from "@/i18n/he";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const denied = searchParams.get("signin") === "denied";
  const { switchTo, localSignIn, googleConfigured, ready } = useSession();
  const [email, setEmail] = useState("tal@playsmart.local");
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    try {
      const ok = await switchTo(email);
      if (ok) router.push("/");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="space-y-2 text-right">
        <p className="text-sm text-zinc-500">{he.brandSub}</p>
        <h1 className="text-3xl font-semibold">{he.login.title}</h1>
        <p className="text-lg text-zinc-600">{he.login.googleHint}</p>
      </header>
      <a
        className="rounded-lg bg-blue-700 px-4 py-3 text-center text-white"
        href="/api/auth/google"
      >
        {he.login.google}
      </a>
      {denied && <p className="text-base text-zinc-700">{he.login.googleDenied}</p>}
      {ready && !googleConfigured && !localSignIn && (
        <p className="text-base text-zinc-700">{he.login.googleMissing}</p>
      )}
      {localSignIn && (
        <>
          <label className="flex flex-col gap-1 text-sm">
            {he.login.localEmail}
            <input
              className="rounded-lg border border-zinc-300 px-3 py-2"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button
            className="rounded-lg border border-zinc-300 px-4 py-3"
            disabled={busy}
            onClick={() => void signIn()}
          >
            {he.login.localSubmit}
          </button>
        </>
      )}
    </main>
  );
}

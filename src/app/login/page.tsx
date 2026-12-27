"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/session-context";
import { he } from "@/i18n/he";

export default function LoginPage() {
  const router = useRouter();
  const { switchTo } = useSession();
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
        <h1 className="text-3xl font-semibold">כניסה</h1>
        <p className="text-lg text-zinc-600">
          הכניסה מתבצעת עם חשבון Google. האימייל חייב להתאים למשתמש פעיל שנוצר מראש.
        </p>
      </header>
      <a
        className="rounded-lg bg-blue-700 px-4 py-3 text-center text-white"
        href="/api/auth/google"
      >
        כניסה עם Google
      </a>
      <label className="flex flex-col gap-1 text-sm">
        אימייל של משתמש פעיל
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
        כניסה מקומית כשאין ספק Google
      </button>
    </main>
  );
}

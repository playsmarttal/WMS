"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { getLastBasketBarcode, setLastBasketBarcode } from "@/lib/prefs";

export default function PackPage() {
  const router = useRouter();
  const [basketBarcode, setBasketBarcode] = useState(getLastBasketBarcode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBasketBarcode(getLastBasketBarcode());
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      setLastBasketBarcode(basketBarcode);
      const res = await fetch("/api/pack/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ basketBarcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Start failed");
      router.push(`/pack/${data.task.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Start failed");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <h1 className="text-2xl font-semibold">עמדת אריזה</h1>
      <p className="mt-2 text-zinc-600">
        סרוק סלסלה שהושלם ליקוטה כדי לפתוח אימות ואריזה.
      </p>

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      <form
        className="mt-8 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <label className="block text-sm text-zinc-600">ברקוד סלסלה</label>
        <input
          value={basketBarcode}
          onChange={(e) => setBasketBarcode(e.target.value)}
          className="floor-input w-full"
          autoFocus
        />
        {busy && <WaitingNotice />}
        <FloorButton
          type="submit"
          icon="pack"
          disabled={busy || !basketBarcode.trim()}
          className="w-full"
        >
          {busy ? he.common.waiting : he.pack.load}
        </FloorButton>
      </form>
    </main>
  );
}

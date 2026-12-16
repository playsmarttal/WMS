"use client";

import { useCallback, useEffect, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";

type Parcel = {
  id: string;
  tracking: string | null;
  externalId: string;
  recipientName: string;
  shipCity: string;
  labelUrl: string | null;
};

export default function HandoverPage() {
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [tracking, setTracking] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    fetch("/api/handover/list")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Failed");
        setParcels(d.parcels);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function scan() {
    if (!tracking.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/handover/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Handover failed");
      setTracking("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{he.handover.title}</h1>
          <p className="mt-1 text-zinc-600">{he.handover.subtitle}</p>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void scan();
        }}
      >
        <input
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          placeholder="PS-SIM-…"
          className="floor-input w-full font-mono"
          autoFocus
        />
        <FloorButton type="submit" icon="handover" disabled={busy} className="w-full">
          {busy ? he.common.waiting : he.handover.scan}
        </FloorButton>
      </form>

      {loading && <WaitingNotice />}
      {busy && <WaitingNotice />}

      <ul className="mt-6 space-y-3">
        {!loading && parcels.length === 0 && (
          <li className="text-zinc-500">{he.handover.empty}</li>
        )}
        {parcels.map((p) => (
          <li
            key={p.id}
            className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
          >
            <div className="font-mono text-lg">{p.tracking}</div>
            <div className="text-sm text-zinc-600">
              {p.externalId} · {p.recipientName} · {p.shipCity}
            </div>
            {p.labelUrl && (
              <a
                href={p.labelUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block text-sm underline"
              >
                תווית
              </a>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}

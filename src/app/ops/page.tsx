"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { he } from "@/i18n/he";

const LABELS = he.status;

export default function OpsPage() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ops/counts")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed to load counts");
        setCounts(data.counts);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{he.ops.title}</h1>
          <p className="mt-2 text-zinc-600">{he.ops.subtitle}</p>
        </div>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          {he.home}
        </Link>
      </div>

      {error && (
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {Object.entries(LABELS).map(([key, label]) => (
          <div
            key={key}
            className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
          >
            <div className="text-3xl font-semibold tabular-nums">
              {counts[key] ?? 0}
            </div>
            <div className="text-sm text-zinc-600">{label}</div>
          </div>
        ))}
      </div>
    </main>
  );
}

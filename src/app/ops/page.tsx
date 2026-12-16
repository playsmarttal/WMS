"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";

const LABELS = he.status;

function visibleError(message: string) {
  if (message.includes("Failed query")) return he.common.error;
  return message;
}

export default function OpsPage() {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [scans, setScans] = useState<{
    count: number;
    medianMs: number | null;
    p95Ms: number | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let stop = false;
    async function load() {
      const slow = window.setTimeout(() => {
        if (!stop) setRefreshing(true);
      }, 300);
      try {
        const [countsRes, scanRes] = await Promise.all([
          fetch("/api/ops/counts"),
          fetch("/api/ops/scan-metrics"),
        ]);
        const countsBody = await countsRes.json().catch(() => ({}));
        const scanBody = await scanRes.json().catch(() => ({}));
        if (stop) return;
        if (!countsRes.ok) {
          setError(visibleError(countsBody.error ?? he.common.error));
        } else {
          setCounts(countsBody.counts ?? {});
          setError(null);
        }
        if (scanRes.ok) {
          setScans(scanBody);
        } else if (countsRes.ok) {
          setError(visibleError(scanBody.error ?? he.common.error));
        }
      } catch (err) {
        if (!stop) {
          setError(visibleError(err instanceof Error ? err.message : he.common.error));
        }
      } finally {
        window.clearTimeout(slow);
        if (!stop) setRefreshing(false);
      }
    }
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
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

      {counts === null && <WaitingNotice />}

      {counts !== null && refreshing && (
        <WaitingNotice label={he.common.updating} compact />
      )}

      {error && (
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      {scans && counts !== null && (
        <p className="mt-6 text-sm text-zinc-600">
          {he.ops.scans}: {scans.count} · {he.ops.median}{" "}
          {scans.medianMs ?? "—"} ms · {he.ops.p95} {scans.p95Ms ?? "—"} ms
        </p>
      )}

      {counts !== null && (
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
      )}
    </main>
  );
}

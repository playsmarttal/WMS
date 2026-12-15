"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { newScanId } from "@/lib/scan-id";

type PackLine = {
  id: string;
  expectedQty: number;
  scannedQty: number;
  status: string;
  sku: string;
  barcode: string;
  description: string;
};

type PackTask = {
  id: string;
  status: string;
  externalId: string;
  notes: string | null;
  basketBarcode: string | null;
  lines: PackLine[];
  parcel: { tracking: string | null; labelUrl: string | null } | null;
};

export function PackTaskClient({ taskId }: { taskId: string }) {
  const [task, setTask] = useState<PackTask | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/pack/task/${taskId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to load task");
    setTask(data.task);
    const next = data.task.lines.find(
      (l: PackLine) => l.scannedQty < l.expectedQty,
    );
    setActiveLineId(next?.id ?? null);
  }, [taskId]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  async function scan() {
    if (!activeLineId || !barcode.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pack/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packTaskLineId: activeLineId,
          barcode,
          clientScanId: newScanId("pack"),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Scan failed");
      setTask(data.task);
      setBarcode("");
      const next = data.task.lines.find(
        (l: PackLine) => l.scannedQty < l.expectedQty,
      );
      setActiveLineId(next?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setBusy(false);
    }
  }

  async function complete() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pack/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packTaskId: taskId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Complete failed");
      setTask(data.task);
      if (data.task.parcel?.labelUrl) {
        window.open(data.task.parcel.labelUrl, "_blank");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Complete failed");
    } finally {
      setBusy(false);
    }
  }

  if (!task) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
        <p className="text-zinc-500">{error ?? "טוען…"}</p>
      </main>
    );
  }

  const done = task.lines.every((l) => l.scannedQty >= l.expectedQty);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">אריזה {task.externalId}</h1>
        <Link href="/pack" className="text-sm text-zinc-500 hover:text-zinc-800">
          חזרה
        </Link>
      </div>
      <p className="mt-2 text-zinc-600">
        סלסלה {task.basketBarcode ?? "—"}
        {task.notes ? ` · ${task.notes}` : ""}
      </p>

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      <ul className="mt-6 space-y-3">
        {task.lines.map((line) => (
          <li
            key={line.id}
            className={`rounded-xl border p-4 text-right shadow-sm ${
              activeLineId === line.id
                ? "border-zinc-900 bg-white"
                : "border-zinc-200 bg-white"
            }`}
          >
            <div className="font-medium">{line.description}</div>
            <div className="text-sm text-zinc-600">
              {line.sku} · ברקוד {line.barcode}
            </div>
            <div className="mt-1 text-sm">
              {line.scannedQty}/{line.expectedQty}
              {line.status === "verified" ? " · אומת" : ""}
              {line.status === "mismatch" ? " · אי-התאמה" : ""}
            </div>
            {activeLineId !== line.id && line.scannedQty < line.expectedQty && (
              <button
                type="button"
                className="mt-2 text-sm text-zinc-700 underline"
                onClick={() => setActiveLineId(line.id)}
              >
                בחר שורה
              </button>
            )}
          </li>
        ))}
      </ul>

      {task.status === "in_progress" && !done && (
        <form
          className="mt-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void scan();
          }}
        >
          <input
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="סרוק ברקוד לאימות"
            className="flex-1 rounded-lg border border-zinc-300 px-3 py-3 text-right"
            autoFocus
          />
          <button
            type="submit"
            disabled={busy || !activeLineId}
            className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50"
          >
            סרוק
          </button>
        </form>
      )}

      {task.status === "in_progress" && done && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void complete()}
          className="mt-6 w-full rounded-xl bg-emerald-700 px-4 py-4 text-lg font-medium text-white disabled:opacity-50"
        >
          סיימתי · הדפס תווית
        </button>
      )}

      {task.status === "completed" && task.parcel && (
        <div className="mt-6 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <div>הזמנה מסומנת למשלוח.</div>
          <div className="font-mono text-lg">{task.parcel.tracking}</div>
          {task.parcel.labelUrl && (
            <a
              href={task.parcel.labelUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block underline"
            >
              פתח תווית
            </a>
          )}
          <div>
            <Link href="/ops" className="underline">
              לוח בקרה
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}

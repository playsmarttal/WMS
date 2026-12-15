"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { newScanId } from "@/lib/scan-id";

type PickLine = {
  id: string;
  expectedQty: number;
  pickedQty: number;
  status: string;
  sku: string;
  barcode: string;
  description: string;
  location: string;
};

type PickTask = {
  id: string;
  status: string;
  externalId: string;
  notes: string | null;
  basketBarcode: string | null;
  lines: PickLine[];
};

export function PickTaskClient({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [task, setTask] = useState<PickTask | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/pick/task/${taskId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to load task");
    setTask(data.task);
    const next = data.task.lines.find(
      (l: PickLine) => l.pickedQty < l.expectedQty,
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
      const res = await fetch("/api/pick/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pickTaskLineId: activeLineId,
          barcode,
          clientScanId: newScanId("pick"),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Scan failed");
      setTask(data.task);
      setBarcode("");
      const next = data.task.lines.find(
        (l: PickLine) => l.pickedQty < l.expectedQty,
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
      const res = await fetch("/api/pick/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pickTaskId: taskId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Complete failed");
      setTask(data.task);
      router.push("/pack");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Complete failed");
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

  const done = task.lines.every((l) => l.pickedQty >= l.expectedQty);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ליקוט {task.externalId}</h1>
        <Link href="/pick" className="text-sm text-zinc-500 hover:text-zinc-800">
          חזרה לתור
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
              מיקום {line.location} · {line.sku} · ברקוד {line.barcode}
            </div>
            <div className="mt-1 text-sm">
              {line.pickedQty}/{line.expectedQty}
              {line.status === "picked" ? " · הושלם" : ""}
            </div>
            {activeLineId !== line.id && line.pickedQty < line.expectedQty && (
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
            placeholder="סרוק ברקוד מוצר"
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
          סיימתי ליקוט → לאריזה
        </button>
      )}

      {task.status === "completed" && (
        <p className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
          הליקוט הושלם. ממשיכים לאריזה.
        </p>
      )}
    </main>
  );
}

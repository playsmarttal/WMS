"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { newScanId } from "@/lib/scan-id";
import { enqueueScan, isNetworkError } from "@/lib/scan-outbox";

type PickLine = {
  id: string;
  expectedQty: number;
  pickedQty: number;
  status: string;
  locationScanned?: boolean;
  sku: string;
  barcode: string;
  description: string;
  location: string;
  lineType?: string;
};

type PickTask = {
  id: string;
  status: string;
  externalId: string;
  notes: string | null;
  basketBarcode: string | null;
  lines: PickLine[];
};

function nextOpenLine(lines: PickLine[]) {
  return lines.find(
    (l) => l.status !== "short" && l.pickedQty < l.expectedQty,
  );
}

export function PickTaskClient({ taskId }: { taskId: string }) {
  const router = useRouter();
  const { confirm, toast } = useFeedback();
  const [task, setTask] = useState<PickTask | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState("");
  const [foundQty, setFoundQty] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/pick/task/${taskId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to load task");
    setTask(data.task);
    setActiveLineId(nextOpenLine(data.task.lines)?.id ?? null);
  }, [taskId]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  async function scan() {
    if (!activeLineId || !barcode.trim()) return;
    setBusy(true);
    setError(null);
    const clientScanId = newScanId("pick");
    const body = {
      pickTaskLineId: activeLineId,
      barcode: barcode.trim(),
      clientScanId,
    };
    try {
      const res = await fetch("/api/pick/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Scan failed");
      setTask(data.task);
      setBarcode("");
      const next = nextOpenLine(data.task.lines);
      setActiveLineId(next?.id ?? null);
      if (next) setFoundQty(String(next.pickedQty));
    } catch (err) {
      if (isNetworkError(err)) {
        await enqueueScan({ id: clientScanId, url: "/api/pick/scan", body });
        setBarcode("");
        toast("אין רשת · הסריקה נשמרה לסנכרון", "info");
      } else {
        const message = err instanceof Error ? err.message : "Scan failed";
        setError(message);
        toast(message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function shortLine(lineId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pick/short", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pickTaskLineId: lineId,
          foundQty: Number(foundQty),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Short failed");
      setTask(data.task);
      const next = nextOpenLine(data.task.lines);
      setActiveLineId(next?.id ?? null);
      if (next) setFoundQty(String(next.pickedQty));
      toast("סומן כחסר במדף", "info");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Short failed";
      setError(message);
      toast(message, "error");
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
      const hasShort = data.task.lines.some((l: PickLine) => l.status === "short");
      toast(hasShort ? "ליקוט הושלם עם חוסרים" : "ליקוט הושלם", "success");
      if (hasShort) {
        router.push("/ops");
      } else {
        router.push("/pack");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Complete failed";
      setError(message);
      toast(message, "error");
      setBusy(false);
    }
  }

  async function cancel() {
    const ok = await confirm({
      title: "ביטול ליקוט?",
      body: "הליקוט וההזמנה יבוטלו. יחידות שנסרקו יוחזרו למלאי.",
      confirmLabel: "בטל ליקוט",
      cancelLabel: "המשך ליקוט",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pick/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pickTaskId: taskId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Cancel failed");
      toast("הליקוט בוטל", "info");
      router.push("/pick");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Cancel failed";
      setError(message);
      toast(message, "error");
      setBusy(false);
    }
  }

  if (!task) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
        {error ? (
          <p className="text-red-700">{error}</p>
        ) : (
          <WaitingNotice />
        )}
      </main>
    );
  }

  const done = task.lines.every(
    (l) => l.status === "short" || l.pickedQty >= l.expectedQty,
  );

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">ליקוט {task.externalId}</h1>
        <Link href="/pick" className="text-sm text-zinc-500 hover:text-zinc-800">
          {he.pick.back}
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
            <div className="font-medium">
              {line.description}
              {line.lineType === "gift" ? ` · ${he.pick.gift}` : ""}
            </div>
            <div className="text-sm text-zinc-600">
              מיקום {line.location} · {line.sku} · ברקוד {line.barcode}
            </div>
            <div className="mt-1 text-sm">
              {line.pickedQty}/{line.expectedQty}
              {line.status === "picked" ? " · הושלם" : ""}
              {line.status === "short" ? " · חסר" : ""}
            </div>
            {task.status === "in_progress" &&
              line.status !== "short" &&
              line.pickedQty < line.expectedQty && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {activeLineId !== line.id && (
                    <button
                      type="button"
                      className="text-sm text-zinc-700 underline"
                      onClick={() => {
                        setActiveLineId(line.id);
                        setFoundQty(String(line.pickedQty));
                      }}
                    >
                      בחר שורה
                    </button>
                  )}
                  {activeLineId === line.id && (
                    <label className="flex items-center gap-2 text-sm text-zinc-600">
                      {he.pick.foundQty}
                      <input
                        type="number"
                        min={0}
                        value={foundQty}
                        onChange={(e) => setFoundQty(e.target.value)}
                        className="w-16 rounded border border-zinc-300 px-2 py-1 text-right"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    className="text-sm text-amber-800 underline"
                    onClick={() => void shortLine(line.id)}
                  >
                    {he.pick.short}
                  </button>
                </div>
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
            placeholder={
              task.lines.find((line) => line.id === activeLineId)?.locationScanned
                ? he.pick.scanProduct
                : he.pick.scanLocation
            }
            className="flex-1 rounded-lg border border-zinc-300 px-3 py-3 text-right"
            autoFocus
          />
          <button
            type="submit"
            disabled={busy || !activeLineId}
            className="rounded-lg bg-zinc-900 px-4 py-3 font-medium text-white disabled:opacity-50"
          >
            {busy ? he.common.waiting : he.pick.scan}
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
          {busy ? he.common.waiting : he.pick.complete}
        </button>
      )}

      {task.status === "in_progress" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void cancel()}
          className="mt-3 w-full rounded-xl border border-red-300 px-4 py-3 text-red-700 disabled:opacity-50"
        >
          {he.pick.cancel}
        </button>
      )}

      {task.status === "completed" && (
        <p className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
          {he.pick.done}
        </p>
      )}
    </main>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { FloorAnchor, FloorButton, FloorLink } from "@/components/floor-button";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { newScanId } from "@/lib/scan-id";
import { WaitingNotice } from "@/components/waiting-notice";
import { enqueueScan, isNetworkError } from "@/lib/scan-outbox";

type PackLine = {
  id: string;
  expectedQty: number;
  scannedQty: number;
  status: string;
  sku: string;
  barcode: string;
  description: string;
  lineType?: string;
};

type PackTask = {
  id: string;
  status: string;
  externalId: string;
  notes: string | null;
  deliveryMethod?: string;
  deliveryInstruction?: string | null;
  basketBarcode: string | null;
  lines: PackLine[];
  parcel: { tracking: string | null; labelUrl: string | null } | null;
  box?: {
    suggested: { name: string; lengthCm: string; widthCm: string; heightCm: string } | null;
  };
};

export function PackTaskClient({ taskId }: { taskId: string }) {
  const { prompt, toast } = useFeedback();
  const [task, setTask] = useState<PackTask | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState("");
  const [failCarrier, setFailCarrier] = useState(false);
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
    load().catch((err: Error) => setError(humanError(err.message)));
  }, [load]);

  async function scan() {
    if (!activeLineId || !barcode.trim()) return;
    setBusy(true);
    setError(null);
    const clientScanId = newScanId("pack");
    const body = {
      packTaskLineId: activeLineId,
      barcode: barcode.trim(),
      clientScanId,
    };
    try {
      const res = await fetch("/api/pack/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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
      if (isNetworkError(err)) {
        await enqueueScan({ id: clientScanId, url: "/api/pack/scan", body });
        setBarcode("");
        toast("אין רשת · הסריקה נשמרה לסנכרון", "info");
      } else {
        const message = humanError(err instanceof Error ? err.message : "Scan failed");
        setError(message);
        toast(message, "error");
      }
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
        body: JSON.stringify({
          packTaskId: taskId,
          simulateCarrierFailure: failCarrier,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Complete failed");
      setTask(data.task);
      setFailCarrier(false);
      toast("תווית נוצרה", "success");
      if (data.task.parcel?.labelUrl) {
        window.open(data.task.parcel.labelUrl, "_blank");
      }
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : "Complete failed");
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function raiseException() {
    const reason = await prompt({
      title: "חריגת אריזה",
      body: "תאר את הבעיה. ההזמנה תועבר להחזקה.",
      label: "סיבה",
      confirmLabel: "סמן חריגה",
    });
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pack/exception", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packTaskId: taskId, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Exception failed");
      setTask(data.task);
      toast("חריגה נרשמה", "info");
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : "Exception failed");
      setError(message);
      toast(message, "error");
    } finally {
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

  const done = task.lines.every((l) => l.scannedQty >= l.expectedQty);
  const box = task.box?.suggested;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">אריזה {task.externalId}</h1>
        <FloorLink href="/pack" icon="back">
          חזרה
        </FloorLink>
      </div>
      <p className="mt-2 text-zinc-600">
        סלסלה {task.basketBarcode ?? "—"}
        {task.notes ? ` · ${task.notes}` : ""}
      </p>
      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
        תזכורת: להדפיס תעודת אריזה
        {task.deliveryMethod && task.deliveryMethod !== "courier" ? " ומניפסט חנות" : ""}.
        {task.deliveryInstruction ? ` הוראת חבילה: ${task.deliveryInstruction}` : ""}
      </p>

      {box && (
        <p className="mt-3 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm">
          {he.pack.boxSuggest}: <strong>{box.name}</strong> ({box.lengthCm}×
          {box.widthCm}×{box.heightCm} ס״מ)
        </p>
      )}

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
              {line.lineType === "gift" ? " · מתנה" : ""}
            </div>
            <div className="text-sm text-zinc-600">
              {line.sku} · ברקוד {line.barcode}
            </div>
            <div className="mt-1 text-sm">
              {line.scannedQty}/{line.expectedQty}
              {line.status === "verified" ? " · אומת" : ""}
              {line.status === "mismatch" ? " · אי-התאמה" : ""}
            </div>
            {activeLineId !== line.id && line.scannedQty < line.expectedQty && (
              <FloorButton
                icon="select"
                tone="light"
                className="mt-3"
                onClick={() => setActiveLineId(line.id)}
              >
                בחר שורה
              </FloorButton>
            )}
          </li>
        ))}
      </ul>

      {task.status === "in_progress" && !done && (
        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void scan();
          }}
        >
          <input
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="סרוק ברקוד לאימות"
            className="floor-input w-full"
            autoFocus
          />
          <FloorButton
            type="submit"
            icon="scan"
            tone="violet"
            disabled={busy || !activeLineId}
            className="w-full"
          >
            {busy ? he.common.waiting : he.pack.scan}
          </FloorButton>
        </form>
      )}

      {task.status === "in_progress" && done && (
        <div className="mt-6 space-y-3">
          {task.deliveryMethod === "courier" || !task.deliveryMethod ? (
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={failCarrier}
                onChange={(e) => setFailCarrier(e.target.checked)}
              />
              {he.pack.carrierFail}
            </label>
          ) : (
            <p className="text-sm text-zinc-600">הזמנת חנות או איסוף עצמי: בלי תווית שליח.</p>
          )}
          <FloorButton
            icon="check"
            tone="green"
            disabled={busy}
            onClick={() => void complete()}
            className="w-full"
          >
            {busy ? he.common.waiting : he.pack.complete}
          </FloorButton>
        </div>
      )}

      {task.status === "in_progress" && (
        <FloorButton
          icon="alert"
          tone="amber"
          disabled={busy}
          onClick={() => void raiseException()}
          className="mt-3 w-full"
        >
          חריגת אריזה
        </FloorButton>
      )}

      {task.status === "completed" && task.parcel && (
        <div className="mt-6 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <div>{he.pack.shipped}</div>
          <div className="font-mono text-lg">{task.parcel.tracking}</div>
          {task.parcel.labelUrl && (
            <FloorAnchor
              href={task.parcel.labelUrl}
              icon="label"
              target="_blank"
              rel="noreferrer"
              className="mt-3 w-full"
            >
              {task.deliveryMethod && task.deliveryMethod !== "courier" ? "הדפסת תעודה ומניפסט" : he.pack.reprint}
            </FloorAnchor>
          )}
          <div className="flex flex-col gap-3">
            <FloorLink href="/handover" icon="handover" className="w-full">
              {he.nav.handover}
            </FloorLink>
            <FloorLink href="/ops" icon="ops" className="w-full">
              {he.nav.ops}
            </FloorLink>
          </div>
        </div>
      )}
    </main>
  );
}

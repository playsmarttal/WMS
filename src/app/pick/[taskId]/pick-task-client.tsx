"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { Badge, Banner, Ltr, Page, Progress, ScanPanel } from "@/components/ui";
import { useSession } from "@/components/session-context";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { isOpenLine, nextLineAfter } from "@/lib/pick-route";
import { newScanId } from "@/lib/scan-id";
import { SCANS_SENT_EVENT, enqueueScan, isNetworkError } from "@/lib/scan-outbox";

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

function locationHint(code: string) {
  const [row, column, bin] = code.split("-");
  if (!row || !column || !bin) return code;
  return `${he.pick.aisle} ${row} · ${he.pick.column} ${column} · ${he.pick.bin} ${bin}`;
}

export function PickTaskClient({ taskId }: { taskId: string }) {
  const router = useRouter();
  const { user } = useSession();
  const { confirm, toast } = useFeedback();
  const inputRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const [task, setTask] = useState<PickTask | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState("");
  const [quantityMode, setQuantityMode] = useState<"scan" | "manual">("scan");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stop = false;
    const load = () => {
      fetch(`/api/pick/task/${taskId}`)
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error ?? he.common.error);
          if (stop) return;
          setTask(data.task);
          setQuantityMode(data.quantityMode === "manual" ? "manual" : "scan");
        })
        .catch((err: Error) => {
          if (!stop) setError(humanError(err.message));
        });
    };
    load();
    window.addEventListener(SCANS_SENT_EVENT, load);
    return () => {
      stop = true;
      window.removeEventListener(SCANS_SENT_EVENT, load);
    };
  }, [taskId]);

  const active = task
    ? (task.lines.find((line) => line.id === activeLineId) ?? nextLineAfter(task.lines) ?? task.lines[0])
    : undefined;
  // A shelf scan has no quantity. Only a product on a confirmed shelf asks for one.
  const askQuantity = quantityMode === "manual" && Boolean(active?.locationScanned);

  function noteTouched(before: PickTask | null, nextTask: PickTask) {
    const touched = nextTask.lines.find((line) => {
      const prev = before?.lines.find((item) => item.id === line.id);
      if (!prev) return false;
      return (
        prev.pickedQty !== line.pickedQty ||
        prev.locationScanned !== line.locationScanned ||
        prev.status !== line.status
      );
    });
    setActiveLineId(nextLineAfter(nextTask.lines, touched?.id)?.id ?? null);
  }

  async function scan() {
    if (!barcode.trim()) return;
    // A scanner sends Enter after the barcode, so the first Enter moves to the quantity.
    if (askQuantity && !(Number(quantity) >= 1)) {
      quantityRef.current?.focus({ preventScroll: true });
      // The action buttons stick to the bottom, so the field has to be brought above them.
      quantityRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    setBusy(true);
    setError(null);
    const clientScanId = newScanId("pick");
    const body = {
      pickTaskId: taskId,
      barcode: barcode.trim(),
      clientScanId,
      ...(askQuantity ? { quantity: Number(quantity) } : {}),
    };
    try {
      const res = await fetch("/api/pick/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      noteTouched(task, data.task);
      setTask(data.task);
      setBarcode("");
      setQuantity("");
      inputRef.current?.focus();
    } catch (err) {
      if (isNetworkError(err)) {
        await enqueueScan({ id: clientScanId, url: "/api/pick/scan", body, userId: user?.id });
        setBarcode("");
        setQuantity("");
        toast(he.pick.offlineSaved, "info");
      } else {
        const message = humanError(err instanceof Error ? err.message : he.common.error);
        setError(message);
        toast(message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function shortLine(line: PickLine) {
    const ok = await confirm({
      title: he.pick.shortTitle,
      body: he.pick.shortBody
        .replace("{picked}", String(line.pickedQty))
        .replace("{total}", String(line.expectedQty))
        .replace("{missing}", String(line.expectedQty - line.pickedQty)),
      confirmLabel: he.pick.short,
      cancelLabel: he.pick.cancelKeep,
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pick/short", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pickTaskLineId: line.id,
          foundQty: line.pickedQty,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      noteTouched(task, data.task);
      setTask(data.task);
      toast(he.pick.shortDone, "info");
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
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
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      setTask(data.task);
      const hasShort = data.task.lines.some((l: PickLine) => l.status === "short");
      toast(hasShort ? he.pick.completeShort : he.pick.completeDone, "success");
      if (hasShort) {
        router.push("/ops");
      } else {
        router.push("/pack");
      }
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    const ok = await confirm({
      title: he.pick.cancelTitle,
      body: he.pick.cancelBody,
      confirmLabel: he.pick.cancelConfirm,
      cancelLabel: he.pick.cancelKeep,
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
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.pick.cancelDone, "info");
      router.push("/pick");
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (!task) {
    return (
      <Page>
        {error ? <Banner tone="danger">{error}</Banner> : <WaitingNotice />}
      </Page>
    );
  }

  const done = task.lines.every(
    (l) => l.status === "short" || l.pickedQty >= l.expectedQty,
  );
  const finishedUnits = task.lines.reduce((sum, line) => sum + line.pickedQty, 0);
  const totalUnits = task.lines.reduce((sum, line) => sum + line.expectedQty, 0);
  const activeIndex = active ? task.lines.indexOf(active) : -1;
  const step = (by: number) => setActiveLineId(task.lines[activeIndex + by]?.id ?? null);
  const lastPicked = [...task.lines].reverse().find((line) => line.pickedQty > 0);

  return (
    <Page>
      <p className="page-sub">
        {he.pick.order} <Ltr>{task.externalId}</Ltr>
        {" · "}
        {he.pick.basket} <Ltr>{task.basketBarcode ?? "—"}</Ltr>
      </p>

      <Progress
        done={finishedUnits}
        total={totalUnits}
        label={`${Math.min(finishedUnits + (done ? 0 : 1), Math.max(totalUnits, 1))} ${he.pick.of} ${totalUnits} ${he.pick.units}`}
      />

      {error && <Banner tone="danger" title={he.common.error}>{error}</Banner>}

      {active && (
        <section className="card card-pad">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-[var(--text-muted)]">{he.pick.nextLocation}</p>
              <div className="location-code">{active.location}</div>
              <p className="page-sub">{locationHint(active.location)}</p>
            </div>
            {active.locationScanned ? (
              <Badge tone="success">{he.pick.locationVerified}</Badge>
            ) : (
              <Badge tone="warning">{he.mvp.notScanned}</Badge>
            )}
          </div>
        </section>
      )}

      {active && (
        <section className="card card-pad">
          {task.lines.length > 1 && (
            <div className="mb-3 flex items-center justify-between gap-3">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={activeIndex <= 0}
                aria-label={he.pick.previousItem}
                onClick={() => step(-1)}
              >
                <Ltr>›</Ltr>
              </button>
              <span className="text-sm font-bold">
                {he.pick.itemOf
                  .replace("{index}", String(activeIndex + 1))
                  .replace("{total}", String(task.lines.length))}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={activeIndex >= task.lines.length - 1}
                aria-label={he.pick.nextItem}
                onClick={() => step(1)}
              >
                <Ltr>‹</Ltr>
              </button>
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-lg font-bold">
                {active.description}
                {active.lineType === "gift" ? ` · ${he.pick.gift}` : ""}
              </div>
              <div className="page-sub">
                {he.mvp.sku} <Ltr>{active.sku}</Ltr>
              </div>
            </div>
            <Badge tone="info">
              {Math.max(active.expectedQty - active.pickedQty, 0)} {he.pick.toScan}
            </Badge>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3">
            <Ltr>
              <span className="text-sm text-[var(--text-muted)]">{active.barcode}</span>
            </Ltr>
            <Ltr>
              <span className="text-2xl font-bold text-[var(--primary)]">
                {active.pickedQty} / {active.expectedQty}
              </span>
            </Ltr>
          </div>
        </section>
      )}

      <ScanPanel
        title={active?.locationScanned ? he.pick.scanProduct : he.pick.scanLocation}
        hint={he.pick.scanHint}
      />
      {lastPicked && (
        <p className="text-sm text-[var(--success)]">
          {he.pick.alreadyPicked}: {lastPicked.description} · {lastPicked.pickedQty}
        </p>
      )}

      {task.status === "in_progress" && !done && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void scan();
          }}
        >
          <input
            ref={inputRef}
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder={he.pick.scanAny}
            className="floor-input"
            autoFocus
          />
          {active && active.status !== "short" && active.pickedQty < active.expectedQty && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="font-bold" aria-live="polite">
                {he.pick.pickedOf
                  .replace("{picked}", String(active.pickedQty))
                  .replace("{total}", String(active.expectedQty))}
              </p>
              {askQuantity && (
                <label className="flex items-center gap-2 text-sm">
                  {he.pick.pickedQty}
                  <input
                    ref={quantityRef}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={active.expectedQty - active.pickedQty}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="field w-20"
                  />
                </label>
              )}
            </div>
          )}
          <div className="handheld-actions">
            <FloorButton
              type="submit"
              icon="scan"
              disabled={busy || !barcode.trim()}
              className="w-full"
            >
              {busy ? he.common.waiting : he.pick.scanItem}
            </FloorButton>
            <div className="grid grid-cols-2 gap-2">
              <FloorButton
                icon="select"
                tone="light"
                disabled={busy}
                onClick={() => inputRef.current?.focus()}
              >
                {he.pick.manual}
              </FloorButton>
              <FloorButton
                icon="alert"
                tone="danger"
                disabled={busy || !active}
                onClick={() => active && void shortLine(active)}
              >
                {he.pick.short}
              </FloorButton>
            </div>
            <FloorButton
              icon="cancel"
              tone="danger"
              disabled={busy}
              onClick={() => void cancel()}
              className="w-full"
            >
              {he.pick.cancel}
            </FloorButton>
          </div>
        </form>
      )}

      {task.status === "in_progress" && done && (
        <div className="handheld-actions">
          <FloorButton
            icon="check"
            disabled={busy}
            onClick={() => void complete()}
            className="w-full"
          >
            {busy ? he.common.waiting : he.pick.complete}
          </FloorButton>
        </div>
      )}

      {task.lines.length > 1 && (
        <section className="card card-pad space-y-2">
          <h2 className="font-bold">{he.pick.items}</h2>
          {task.lines.map((line) => (
            <button
              key={line.id}
              type="button"
              className={`pick-card ${line.id === active?.id ? "selected" : ""}`}
              aria-current={line.id === active?.id ? "true" : undefined}
              onClick={() => {
                setActiveLineId(line.id);
                window.scrollTo({ top: 0 });
              }}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-bold">{line.description}</span>
                  <Ltr>
                    <span className="page-sub">{line.location}</span>
                  </Ltr>
                </span>
                <Badge
                  tone={line.status === "short" ? "danger" : isOpenLine(line) ? "neutral" : "success"}
                >
                  {line.status === "short" ? `${he.pick.itemShort} · ` : ""}
                  {line.pickedQty} {he.pick.of} {line.expectedQty}
                </Badge>
              </span>
            </button>
          ))}
        </section>
      )}

      {task.status === "completed" && (
        <Banner tone="success">{he.pick.done}</Banner>
      )}
    </Page>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FloorAnchor, FloorButton, FloorLink } from "@/components/floor-button";
import { Badge, Banner, Ltr, Page, ScanPanel, StatusBadge } from "@/components/ui";
import { useSession } from "@/components/session-context";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { newScanId } from "@/lib/scan-id";
import { useSort } from "@/components/sort-table";
import { WaitingNotice } from "@/components/waiting-notice";
import { SCANS_SENT_EVENT, enqueueScan, isNetworkError } from "@/lib/scan-outbox";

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

function deliveryLabel(method?: string) {
  if (method === "store_run") return he.pack.storeRun;
  if (method === "self_pickup") return he.pack.selfPickup;
  return he.pack.courier;
}

export function PackTaskClient({ taskId }: { taskId: string }) {
  const router = useRouter();
  const { user } = useSession();
  const { prompt, confirm, toast } = useFeedback();
  const inputRef = useRef<HTMLInputElement>(null);
  const [task, setTask] = useState<PackTask | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState("");
  const [failCarrier, setFailCarrier] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sorted = useSort(task?.lines ?? [], {
    item: (line) => line.description,
    picked: (line) => line.expectedQty,
    verified: (line) => line.scannedQty,
    state: (line) => (line.scannedQty >= line.expectedQty ? 1 : 0),
  });

  useEffect(() => {
    let stop = false;
    const load = () => {
      fetch(`/api/pack/task/${taskId}`)
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error ?? he.common.error);
          if (stop) return;
          setTask(data.task);
          const next = data.task.lines.find(
            (l: PackLine) => l.scannedQty < l.expectedQty,
          );
          setActiveLineId(next?.id ?? null);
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
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      setTask(data.task);
      setBarcode("");
      const next = data.task.lines.find(
        (l: PackLine) => l.scannedQty < l.expectedQty,
      );
      setActiveLineId(next?.id ?? null);
    } catch (err) {
      if (isNetworkError(err)) {
        await enqueueScan({ id: clientScanId, url: "/api/pack/scan", body, userId: user?.id });
        setBarcode("");
        toast(he.pack.offlineSaved, "info");
      } else {
        const message = humanError(err instanceof Error ? err.message : he.common.error);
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
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      setTask(data.task);
      setFailCarrier(false);
      toast(he.pack.labelCreated, "success");
      if (data.task.parcel?.labelUrl) {
        window.open(data.task.parcel.labelUrl, "_blank");
      }
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function returnToQueue() {
    const ok = await confirm({
      title: he.pack.cancelTitle,
      body: he.pack.cancelBody,
      confirmLabel: he.pack.cancelConfirm,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pack/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packTaskId: taskId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.pack.cancelDone, "success");
      router.push("/pack");
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
      setError(message);
      toast(message, "error");
      setBusy(false);
    }
  }

  async function raiseException() {
    const reason = await prompt({
      title: he.pack.exceptionTitle,
      body: he.pack.exceptionBody,
      label: he.pack.exceptionReason,
      confirmLabel: he.pack.exceptionConfirm,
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
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      setTask(data.task);
      toast(he.pack.exceptionDone, "info");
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

  const done = task.lines.every((l) => l.scannedQty >= l.expectedQty);
  const box = task.box?.suggested;
  const verified = task.lines.filter((l) => l.scannedQty >= l.expectedQty).length;

  return (
    <Page>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="page-title">{he.pack.title}</h1>
          <p className="page-sub">{he.pack.subtitle}</p>
        </div>
        <FloorLink href="/pack" icon="back" tone="light">
          {he.pack.changeBasket}
        </FloorLink>
      </div>

      {error && <Banner tone="danger">{error}</Banner>}

      <div className="two-col">
        <section className="card">
          <div className="card-pad">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  {he.pack.order} <Ltr>#{task.externalId}</Ltr>
                </h2>
                <p className="page-sub">
                  {he.pack.basket} <Ltr>{task.basketBarcode ?? "—"}</Ltr>
                  {" · "}
                  {deliveryLabel(task.deliveryMethod)}
                </p>
              </div>
              <Badge tone={done ? "success" : "info"}>
                {verified} {he.pick.of} {task.lines.length} {he.pack.verifiedCount}
              </Badge>
            </div>
          </div>
          {task.notes && (
            <div className="px-5 pb-3">
              <Banner tone="warning" title={he.pack.packNote}>
                {task.notes}
              </Banner>
            </div>
          )}
          {task.status === "in_progress" && !done && (
            <form
              className="card-pad space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void scan();
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <ScanPanel title={he.pack.scanFromBasket} hint={he.pack.scanFromBasketHint} />
                <FloorButton
                  icon="select"
                  tone="light"
                  onClick={() => inputRef.current?.focus()}
                >
                  {he.pack.manual}
                </FloorButton>
              </div>
              <input
                ref={inputRef}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder={he.pack.scanPlaceholder}
                className="floor-input"
                autoFocus
              />
              <FloorButton
                type="submit"
                icon="scan"
                disabled={busy || !activeLineId}
                className="w-full"
              >
                {busy ? he.common.waiting : he.pack.scan}
              </FloorButton>
            </form>
          )}
          <div className="table-wrap rounded-none border-0">
            <table className="data-table">
              <thead>
                <tr>
                  {sorted.th("item", he.pack.item)}
                  {sorted.th("picked", he.pack.picked)}
                  {sorted.th("verified", he.pack.verified)}
                  {sorted.th("state", he.pack.state)}
                </tr>
              </thead>
              <tbody>
                {sorted.rows.map((line) => (
                  <tr key={line.id}>
                    <td>
                      <div className="font-bold">
                        {line.description}
                        {line.lineType === "gift" ? ` · ${he.pack.gift}` : ""}
                      </div>
                      <div className="page-sub">
                        <Ltr>{line.sku}</Ltr>
                      </div>
                      {activeLineId !== line.id && line.scannedQty < line.expectedQty && (
                        <FloorButton
                          icon="select"
                          tone="light"
                          className="mt-2"
                          onClick={() => setActiveLineId(line.id)}
                        >
                          {he.pack.selectLine}
                        </FloorButton>
                      )}
                    </td>
                    <td>
                      <Ltr>{line.expectedQty}</Ltr>
                    </td>
                    <td>
                      <Ltr>{line.scannedQty}</Ltr>
                    </td>
                    <td>
                      <StatusBadge
                        value={line.scannedQty >= line.expectedQty ? "verified" : line.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card card-pad space-y-4">
          <h2 className="text-xl font-bold">{he.pack.packingLabel}</h2>
          <p className="page-sub">{he.pack.boxHint}</p>
          {box && (
            <div className="banner banner-info">
              <div>
                <div className="font-bold">{box.name}</div>
                <div className="text-sm">
                  <Ltr>
                    {box.lengthCm} × {box.widthCm} × {box.heightCm}
                  </Ltr>{" "}
                  {he.pack.cm}
                </div>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between text-sm">
            <span>{he.pack.deliveryMethod}</span>
            <span className="font-bold">{deliveryLabel(task.deliveryMethod)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span>{he.pack.printer}</span>
            <Badge tone="success">{he.pack.printerReady}</Badge>
          </div>
          {done && task.status === "in_progress" && (
            <Banner tone="success" title={he.pack.allVerified}>
              {he.pack.allVerifiedHint}
            </Banner>
          )}
          {task.status === "in_progress" && done && (
            <div className="space-y-3">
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
                <p className="page-sub">{he.pack.noCourierLabel}</p>
              )}
              <FloorButton
                icon="label"
                disabled={busy}
                onClick={() => void complete()}
                className="w-full"
              >
                {busy ? he.common.waiting : he.pack.complete}
              </FloorButton>
              <p className="page-sub">{he.pack.afterLabel}</p>
            </div>
          )}
          {task.status === "in_progress" && (
            <>
              <FloorButton
                icon="cancel"
                tone="light"
                disabled={busy}
                onClick={() => void returnToQueue()}
                className="w-full"
              >
                {he.pack.cancel}
              </FloorButton>
              <FloorButton
                icon="alert"
                tone="amber"
                disabled={busy}
                onClick={() => void raiseException()}
                className="w-full"
              >
                {he.pack.exceptionTitle}
              </FloorButton>
            </>
          )}
          {task.status === "completed" && task.parcel && (
            <div className="space-y-3">
              <Banner tone="success">{he.pack.shipped}</Banner>
              <div className="text-lg font-bold">
                <Ltr>{task.parcel.tracking}</Ltr>
              </div>
              {task.parcel.labelUrl && (
                <FloorAnchor
                  href={task.parcel.labelUrl}
                  icon="label"
                  target="_blank"
                  rel="noreferrer"
                  className="w-full"
                >
                  {task.deliveryMethod && task.deliveryMethod !== "courier"
                    ? he.pack.printSlip
                    : he.pack.reprint}
                </FloorAnchor>
              )}
              <FloorLink href="/handover" icon="handover" className="w-full">
                {he.nav.handover}
              </FloorLink>
            </div>
          )}
        </aside>
      </div>

      <div className="card card-pad step-pills">
        <Badge tone={task.status === "completed" ? "success" : "info"}>3 {he.pack.stepLabel}</Badge>
        <Badge tone={done ? "success" : "info"}>2 {he.pack.stepVerify}</Badge>
        <Badge tone="success">1 {he.pack.stepBasket}</Badge>
      </div>
    </Page>
  );
}

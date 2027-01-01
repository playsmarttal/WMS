"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { deliveryMethodLabel } from "@/components/order-detail";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Ltr, Page, PageHeader, ScanPanel } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

type Parcel = {
  id: string;
  tracking: string | null;
  externalId: string;
  labelUrl: string | null;
  deliveryMethod?: string;
  deliveryInstruction?: string | null;
};

export default function HandoverPage() {
  return (
    <ScreenGate screen="handover">
      <HandoverDesk />
    </ScreenGate>
  );
}

function HandoverDesk() {
  const { toast } = useFeedback();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastHanded, setLastHanded] = useState<string | null>(null);
  const { pageRows, pager, th } = useSortedPages(parcels, {
    order: (row) => row.externalId,
    tracking: (row) => row.tracking,
    method: (row) => deliveryMethodLabel(row.deliveryMethod),
  });
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    fetch("/api/handover/list")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setParcels(data.parcels);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function scan(code: string) {
    const value = code.trim();
    if (!value) return;
    setBusy(true);
    try {
      const res = await fetch("/api/handover/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.handover.handed, "success");
      setLastHanded(value);
      setTracking("");
      load();
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <PageHeader
        title={he.handover.title}
        subtitle={he.handover.subtitle}
        action={
          <Link href="/audit" className="btn btn-secondary">
            {he.handover.journal}
          </Link>
        }
      />

      {(loading || busy) && <WaitingNotice />}

      <div className="two-col">
        <section className="card">
          <div className="card-pad">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">{he.handover.labeled}</h2>
                <p className="page-sub">{he.handover.scanPanel}</p>
              </div>
              <Badge tone="info">
                {parcels.length} {he.handover.inBatch}
              </Badge>
            </div>
          </div>
          <form
            className="card-pad space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void scan(tracking);
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <ScanPanel title={he.handover.scan} hint={he.handover.scanHint} />
              <FloorButton
                icon="select"
                tone="light"
                type="button"
                onClick={() => inputRef.current?.focus()}
              >
                {he.handover.manual}
              </FloorButton>
            </div>
            <input
              ref={inputRef}
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="PS-SIM-…"
              className="floor-input w-full"
              autoFocus
            />
            <FloorButton type="submit" icon="scan" disabled={busy} className="w-full">
              {busy ? he.common.waitingTitle : he.handover.scan}
            </FloorButton>
          </form>
          <div className="table-wrap rounded-none border-0">
            <table className="data-table">
              <thead>
                <tr>
                  {th("order", he.handover.order)}
                  {th("tracking", he.handover.trackingNo)}
                  {th("method", he.pack.deliveryMethod)}
                  <th>{he.handover.scanState}</th>
                </tr>
              </thead>
              <tbody>
                {parcels.length === 0 && (
                  <tr>
                    <td colSpan={4}>{he.handover.empty}</td>
                  </tr>
                )}
                {pageRows.map((parcel) => (
                  <tr key={parcel.id}>
                    <td>
                      <Ltr><span className="order-id">#{parcel.externalId}</span></Ltr>
                    </td>
                    <td>
                      <Ltr>{parcel.tracking ?? "—"}</Ltr>
                    </td>
                    <td>{deliveryMethodLabel(parcel.deliveryMethod)}</td>
                    <td>
                      <button
                        type="button"
                        className="badge badge-warning"
                        disabled={busy || !parcel.tracking}
                        onClick={() => void scan(parcel.tracking ?? "")}
                      >
                        {he.handover.waitingScan}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pager}
          </div>
        </section>

        <aside className="card card-pad space-y-4">
          <h2 className="text-xl font-bold">{he.handover.batch}</h2>
          <p className="page-sub">{he.shell.warehouse}</p>
          <div className="flex items-center justify-between text-sm">
            <span>{he.handover.scanState}</span>
            <span className="font-bold">
              {parcels.length} {he.handover.waitingScan}
            </span>
          </div>
          {parcels[0] && (
            <FloorButton
              icon="handover"
              className="w-full"
              disabled={busy || !parcels[0].tracking}
              onClick={() => void scan(parcels[0].tracking ?? "")}
            >
              {he.handover.hand} {parcels[0].externalId}
            </FloorButton>
          )}
        </aside>
      </div>

      {lastHanded && (
        <div className="card card-pad flex items-center justify-between gap-3">
          <div>
            <div className="font-bold">{he.handover.lastHandover}</div>
            <p className="page-sub">
              <Ltr>{lastHanded}</Ltr>
            </p>
          </div>
          <Badge tone="success">{he.handover.completed}</Badge>
        </div>
      )}
    </Page>
  );
}

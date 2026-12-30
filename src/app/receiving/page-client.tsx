"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Banner, Ltr, Page, PageHeader, ScanPanel, StatusBadge } from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import { statusOrder } from "@/domain/status-tone";
import { he } from "@/i18n/he";

type PoRow = {
  id: string;
  status: string;
  supplier: string;
  productId: string;
  sku: string;
  quantity: number;
  suggestedLocation?: { id: string; code: string } | string | null;
};

export default function ReceivingPage() {
  return (
    <ScreenGate screen="receiving">
      <ReceivingDesk />
    </ScreenGate>
  );
}

function ReceivingDesk() {
  const [rows, setRows] = useState<PoRow[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [receivedQty, setReceivedQty] = useState("");
  const [damagedQty, setDamagedQty] = useState("0");
  const [locationBarcode, setLocationBarcode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const qtyRef = useRef<HTMLInputElement>(null);
  const damagedRef = useRef<HTMLInputElement>(null);

  async function load() {
    const res = await fetch("/api/mvp?view=receiving");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? he.common.error);
    const next = (data.rows ?? []) as PoRow[];
    setRows(next);
    setSelectedId((current) => current || next[0]?.id || "");
  }

  useEffect(() => {
    fetch("/api/mvp?view=receiving")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        const next = (data.rows ?? []) as PoRow[];
        setRows(next);
        setSelectedId((current) => current || next[0]?.id || "");
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const selected = rows?.find((row) => row.id === selectedId) ?? rows?.[0] ?? null;
  const suggestedCode =
    typeof selected?.suggestedLocation === "string"
      ? selected.suggestedLocation
      : selected?.suggestedLocation?.code ?? "";
  const lines = useMemo(
    () => (rows ?? []).filter((row) => !selected || row.id === selected.id || row.supplier === selected.supplier),
    [rows, selected],
  );
  const { pageRows, pager, th } = useSortedPages(
    lines,
    { item: (row) => row.sku, expected: (row) => Number(row.quantity), state: (row) => statusOrder(row.status) },
    { resetKey: selected?.supplier },
  );
  const expected = lines.reduce((sum, row) => sum + Number(row.quantity), 0);
  const received = Number(receivedQty || selected?.quantity || 0);
  const damaged = Number(damagedQty || 0);
  const good = Math.max(received - damaged, 0);
  const gap = Math.max(expected - received, 0);

  async function receive() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/mvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "receivePurchaseOrder",
          purchaseOrderId: selected.id,
          receivedQty: String(received),
          damagedQty: String(damaged),
          locationBarcode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : he.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <PageHeader
        title={he.mvp.receivingTitle}
        subtitle={he.mvp.receivingSubtitle}
        action={
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!rows || rows.length < 2}
            onClick={() => {
              if (!rows?.length) return;
              const index = rows.findIndex((row) => row.id === selectedId);
              const next = rows[(index + 1) % rows.length];
              setSelectedId(next.id);
              setReceivedQty("");
              setDamagedQty("0");
              setLocationBarcode("");
            }}
          >
            {he.mvp.changePo}
          </button>
        }
      />
      {error && <Banner tone="danger">{error}</Banner>}
      {rows === null && <WaitingNotice />}

      {selected && (
        <div className="two-col">
          <section className="card">
            <div className="card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">
                    {he.mvp.purchaseOrder} <Ltr>{selected.id.slice(0, 8)}</Ltr>
                  </h2>
                  <p className="page-sub">{selected.supplier}</p>
                </div>
                <Badge tone="info">{he.mvp.receiveInProgress}</Badge>
              </div>
              <div className="step-pills mt-3">
                <Badge tone="info">3 {he.mvp.putawayTitle}</Badge>
                <Badge tone="info">2 {he.mvp.receivingTitle}</Badge>
                <Badge tone="success">1 {he.mvp.purchaseOrder}</Badge>
              </div>
            </div>
            <div className="card-pad space-y-3">
              <div className="flex items-start justify-between gap-3">
                <ScanPanel title={he.mvp.scanItemBarcode} hint={he.mvp.scanItemHint} />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => qtyRef.current?.focus()}
                >
                  {he.mvp.qtyReceive}
                </button>
              </div>
              <label className="block text-sm">
                {he.mvp.received}
                <input
                  ref={qtyRef}
                  className="field mt-1"
                  value={receivedQty}
                  onChange={(event) => setReceivedQty(event.target.value)}
                  placeholder={String(selected.quantity)}
                />
              </label>
              <label className="block text-sm">
                {he.mvp.damaged}
                <input
                  ref={damagedRef}
                  className="field mt-1"
                  value={damagedQty}
                  onChange={(event) => setDamagedQty(event.target.value)}
                />
              </label>
              <label className="block text-sm">
                {he.mvp.locationScan}
                <input
                  className="field mt-1"
                  value={locationBarcode}
                  onChange={(event) => setLocationBarcode(event.target.value)}
                  placeholder={suggestedCode}
                />
              </label>
            </div>
            <div className="table-wrap rounded-none border-0">
              <table className="data-table">
                <thead>
                  <tr>
                    {th("item", he.stock.item)}
                    {th("expected", he.mvp.expectedQty)}
                    <th>{he.mvp.receivedUnits}</th>
                    <th>{he.mvp.damagedUnits}</th>
                    {th("state", he.pack.state)}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => (
                    <tr key={`${row.id}-${row.sku}`} onClick={() => setSelectedId(row.id)}>
                      <td>
                        <div className="font-bold">{row.sku}</div>
                        <div className="page-sub">
                          <Ltr>{row.sku}</Ltr>
                        </div>
                      </td>
                      <td>{row.quantity}</td>
                      <td>{row.id === selected.id ? received : "—"}</td>
                      <td>{row.id === selected.id ? damaged : "—"}</td>
                      <td>
                        <StatusBadge value={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pager}
            </div>
            <div className="card-pad">
              <FloorButton
                icon="alert"
                tone="amber"
                onClick={() => damagedRef.current?.focus()}
              >
                {he.mvp.reportDamaged}
              </FloorButton>
            </div>
          </section>

          <aside className="card card-pad space-y-4">
            <h2 className="text-xl font-bold">{he.mvp.receiveSummary}</h2>
            <p className="page-sub">{he.mvp.receiveSummaryHint}</p>
            <div className="flex justify-between"><span>{he.mvp.expected}</span><strong>{expected}</strong></div>
            <div className="flex justify-between"><span>{he.mvp.receivedUnits}</span><strong>{received}</strong></div>
            <div className="flex justify-between"><span>{he.mvp.damagedUnits}</span><strong>{damaged}</strong></div>
            <div className="flex justify-between"><span>{he.mvp.goodForPutaway}</span><strong>{good}</strong></div>
            {gap > 0 && (
              <Banner tone="warning" title={`${he.mvp.variance} ${gap}`}>
                {he.mvp.receiveSummaryHint}
              </Banner>
            )}
            <FloorButton icon="check" className="w-full" disabled={busy} onClick={() => void receive()}>
              {he.mvp.finishReceive}
            </FloorButton>
          </aside>
        </div>
      )}
    </Page>
  );
}

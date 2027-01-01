"use client";

import { useEffect, useMemo, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Banner, Ltr, Page, PageHeader, StatusBadge } from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";

type CountRow = {
  id: string;
  status: string;
  expectedQty: number;
  countedQty: number | null;
  basketBarcode: string | null;
  productId: string | null;
  locationId: string | null;
};

type Lookup = { id: string; sku?: string; description?: string; row?: string; column?: string; bin?: string };

export default function CountsPage() {
  return (
    <ScreenGate screen="counts">
      <CountsDesk />
    </ScreenGate>
  );
}

function CountsDesk() {
  const [rows, setRows] = useState<CountRow[] | null>(null);
  const [products, setProducts] = useState<Lookup[]>([]);
  const [locations, setLocations] = useState<Lookup[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const binOf = (row: CountRow) => {
    const bin = locations.find((entry) => entry.id === row.locationId);
    return bin ? `${bin.row}-${bin.column}-${bin.bin}` : null;
  };
  const { pageRows, pager, th } = useSortedPages(rows ?? [], {
    item: (row) => products.find((entry) => entry.id === row.productId)?.description ?? row.productId,
    location: binOf,
    expected: (row) => row.expectedQty,
    counted: (row) => row.countedQty,
    variance: (row) => (row.countedQty ?? 0) - row.expectedQty,
  });

  async function load() {
    const [countsRes, lookupRes] = await Promise.all([
      fetch("/api/mvp?view=counts"),
      fetch("/api/mvp?view=lookups"),
    ]);
    const counts = await countsRes.json();
    if (!countsRes.ok) throw new Error(counts.error ?? he.common.error);
    const next = (counts.rows ?? []) as CountRow[];
    setRows(next);
    setSelectedId((current) => current || next[0]?.id || "");
    if (lookupRes.ok) {
      const lookups = await lookupRes.json();
      setProducts(lookups.products ?? []);
      setLocations(lookups.locations ?? []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/mvp?view=counts"),
      fetch("/api/mvp?view=lookups"),
    ])
      .then(async ([countsRes, lookupRes]) => {
        const counts = await countsRes.json();
        if (!countsRes.ok) throw new Error(counts.error ?? he.common.error);
        const next = (counts.rows ?? []) as CountRow[];
        setRows(next);
        setSelectedId((current) => current || next[0]?.id || "");
        if (lookupRes.ok) {
          const lookups = await lookupRes.json();
          setProducts(lookups.products ?? []);
          setLocations(lookups.locations ?? []);
        }
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const selected = rows?.find((row) => row.id === selectedId) ?? rows?.[0] ?? null;
  const product = products.find((row) => row.id === selected?.productId);
  const location = locations.find((row) => row.id === selected?.locationId);
  const variance = (selected?.countedQty ?? 0) - (selected?.expectedQty ?? 0);
  const pending = useMemo(
    () => (rows ?? []).filter((row) => row.status === "counted" || row.status === "open"),
    [rows],
  );

  async function decide(approve: boolean) {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/mvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "decideCount",
          taskId: selected.id,
          approve: approve ? "true" : "false",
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
        title={he.mvp.countsReview}
        subtitle={he.mvp.countsSubtitle}
        action={<span className="chip">{he.mvp.allCountTasks}</span>}
      />
      {error && <Banner tone="danger">{error}</Banner>}
      {rows === null && <WaitingNotice />}

      {rows && rows.length === 0 && <p className="page-sub">{he.mvp.empty}</p>}

      {selected && (
        <div className="two-col">
          <section className="card">
            <div className="card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">
                    {he.mvp.task} <Ltr>{selected.id.slice(0, 8)}</Ltr>
                  </h2>
                  <p className="page-sub">
                    {location ? `${location.row}-${location.column}-${location.bin}` : he.mvp.locationsTitle}
                  </p>
                </div>
                <Badge tone="warning">{he.mvp.pendingApproval}</Badge>
              </div>
              <div className="step-pills mt-3">
                <Badge tone="info">3 {he.mvp.varianceCheck}</Badge>
                <Badge tone="success">2 {he.mvp.itemsCounted}</Badge>
                <Badge tone="success">1 {he.mvp.locationsVerified}</Badge>
              </div>
            </div>
            <div className="table-wrap rounded-none border-0">
              <table className="data-table">
                <thead>
                  <tr>
                    {th("item", he.stock.item)}
                    {th("location", he.stock.location)}
                    {th("expected", he.mvp.expectedQty)}
                    {th("counted", he.mvp.countedQty)}
                    {th("variance", he.mvp.variance)}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => {
                    const item = products.find((entry) => entry.id === row.productId);
                    const delta = (row.countedQty ?? 0) - row.expectedQty;
                    return (
                      <tr key={row.id} onClick={() => setSelectedId(row.id)}>
                        <td>
                          <div className="font-bold">{item?.description ?? item?.sku ?? row.productId}</div>
                          <div className="page-sub"><Ltr>{item?.sku ?? "—"}</Ltr></div>
                        </td>
                        <td>
                          <Ltr>{binOf(row) ?? "—"}</Ltr>
                        </td>
                        <td>{row.expectedQty}</td>
                        <td>{row.countedQty ?? "—"}</td>
                        <td>
                          <Badge tone={delta === 0 ? "success" : "danger"}>{delta}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {pager}
            </div>
            {variance !== 0 && (
              <div className="card-pad">
                <Banner tone="warning" title={he.mvp.varianceCheck}>
                  {he.mvp.countsSubtitle}
                </Banner>
              </div>
            )}
          </section>

          <aside className="card card-pad space-y-4">
            <h2 className="text-xl font-bold">{he.mvp.opsDecision}</h2>
            <p className="page-sub">{he.mvp.adjustAfterApprove}</p>
            <div className="flex items-center justify-between">
              <span>{he.mvp.proposedChange}</span>
              <Badge tone={variance === 0 ? "success" : "danger"}>
                {variance} {he.pick.units}
              </Badge>
            </div>
            <label className="block text-sm font-bold">
              {he.mvp.adjustReason}
              <input
                className="field mt-2"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <FloorButton
              icon="check"
              className="w-full"
              disabled={busy || (variance !== 0 && !reason.trim())}
              onClick={() => void decide(true)}
            >
              {he.mvp.approveAdjust}
            </FloorButton>
            <FloorButton
              icon="select"
              tone="light"
              className="w-full"
              disabled={busy}
              onClick={() => void decide(false)}
            >
              {he.mvp.recount}
            </FloorButton>
            <p className="page-sub">{he.mvp.countLedgerNote}</p>
            <StatusBadge value={selected.status} />
            <p className="page-sub">{pending.length} {he.mvp.pendingApproval}</p>
            {product && <p className="page-sub">{product.description}</p>}
          </aside>
        </div>
      )}
    </Page>
  );
}

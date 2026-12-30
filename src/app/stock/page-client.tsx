"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Ltr, Page, PageHeader } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { historyReasonLabel, ledgerTypeLabel } from "@/lib/history-labels";
import { humanError } from "@/lib/human-error";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

type StockRow = {
  productId: string;
  sku: string;
  barcode?: string;
  description: string;
  onHand: number;
  reserved: number;
  available: number;
  stockAgeDays: number | null;
  recommendedAge: string | null;
  pickLocation?: string | null;
};

type HistoryRow = {
  kind: string;
  type: string;
  quantity: number;
  externalId?: string;
  reason?: string | null;
  createdAt: string;
};

export default function StockPage() {
  return (
    <ScreenGate screen="stock">
      <StockTable />
    </ScreenGate>
  );
}

function StockTable() {
  const { toast } = useFeedback();
  const [stock, setStock] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/stock")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setStock(data.stock);
        setSelectedId(data.stock[0]?.productId ?? null);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    if (!selectedId) return;
    fetch(`/api/mvp?view=history&productId=${selectedId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) return;
        setHistory((data.rows ?? []).slice(-3).reverse());
      })
      .catch(() => setHistory([]));
  }, [selectedId]);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return stock;
    return stock.filter((row) =>
      `${row.sku} ${row.description} ${row.barcode ?? ""}`.toLowerCase().includes(needle),
    );
  }, [search, stock]);

  const { pageRows, pager, th } = useSortedPages(
    rows,
    {
      item: (row) => row.description,
      onHand: (row) => row.onHand,
      reserved: (row) => row.reserved,
      available: (row) => row.available,
      location: (row) => row.pickLocation,
    },
    { resetKey: search },
  );

  const selected = stock.find((row) => row.productId === selectedId) ?? rows[0] ?? null;

  return (
    <Page>
      <PageHeader
        title={he.stock.title}
        subtitle={he.stock.subtitle}
        action={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => searchRef.current?.focus()}
          >
            {he.stock.advanced}
          </button>
        }
      />

      {loading && <WaitingNotice />}

      <div className="two-col">
        <section className="card">
          <div className="card-pad flex flex-wrap items-center gap-3">
            <label className="search-field flex-1">
              <Icon name="search" size={16} />
              <input
                ref={searchRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={he.stock.search}
              />
            </label>
            <span className="chip">{he.stock.allAreas}</span>
          </div>
          <div className="table-wrap rounded-none border-0">
            <table className="data-table">
              <thead>
                <tr>
                  {th("item", he.stock.item)}
                  {th("onHand", he.stock.onHand)}
                  {th("reserved", he.stock.reserved)}
                  {th("available", he.stock.available)}
                  {th("location", he.stock.location)}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5}>{he.stock.empty}</td>
                  </tr>
                )}
                {pageRows.map((row) => (
                  <tr
                    key={row.productId}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(row.productId)}
                  >
                    <td>
                      <div className="font-bold">{row.description}</div>
                      <div className="page-sub">
                        <Ltr>{row.sku}</Ltr>
                      </div>
                    </td>
                    <td>{row.onHand}</td>
                    <td>{row.reserved}</td>
                    <td>
                      <Badge tone={row.available > 0 ? "success" : "danger"}>{row.available}</Badge>
                    </td>
                    <td>
                      <Ltr>{row.pickLocation ?? "—"}</Ltr>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pager}
        </section>

        {selected && (
          <aside className="card card-pad space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{selected.description}</h2>
                <p className="page-sub">
                  <Ltr>
                    {selected.sku}
                    {selected.barcode ? ` · ${selected.barcode}` : ""}
                  </Ltr>
                </p>
              </div>
              <Badge tone="success">{he.stock.availableStock}</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>{he.stock.stockAge}</span>
              <Badge tone="neutral">
                {selected.stockAgeDays ?? "—"} {he.stock.days}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>{he.stock.pickLocation}</span>
              <Badge tone="info">
                <Ltr>{selected.pickLocation ?? "—"}</Ltr>
              </Badge>
            </div>
            <div>
              <h3 className="font-bold">{he.stock.ledger}</h3>
              <p className="page-sub">{he.stock.ledgerHint}</p>
              <ul className="mt-3 space-y-3">
                {history.map((row, index) => {
                  const stamp = formatWarehouseStamp(row.createdAt);
                  const incoming = row.kind === "ledger" && row.type !== "pick";
                  return (
                    <li key={`${row.createdAt}-${index}`} className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-bold">
                          {historyReasonLabel(row.reason ?? "") || row.externalId || ledgerTypeLabel(row.type)}
                        </div>
                        <p className="page-sub">
                          <Ltr>{stamp.time}</Ltr>
                        </p>
                      </div>
                      <Badge tone={incoming ? "success" : "info"}>
                        {incoming ? "+" : "−"}
                        {row.quantity}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Link href={`/history?productId=${selected.productId}`} className="btn btn-secondary w-full">
              {he.stock.allMoves}
            </Link>
          </aside>
        )}
      </div>
    </Page>
  );
}

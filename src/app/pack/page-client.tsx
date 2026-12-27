"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DataTable, RowButton } from "@/components/data-table";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { FloorButton } from "@/components/floor-button";
import { ScreenGate } from "@/components/screen-gate";
import { Ltr, Page, PageHeader } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { matchesTableFilters } from "@/domain/table-filters";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { getLastBasketBarcode, setLastBasketBarcode } from "@/lib/prefs";

type PackRow = {
  id: string;
  externalId: string;
  type: "standard" | "same_day";
  recipientName: string;
  shipCity: string;
  notes: string | null;
  basketBarcode: string;
};

const packFilters: ColumnFilter[] = [
  { id: "order", label: he.pack.order },
  { id: "basket", label: he.pack.basket },
  { id: "customer", label: he.pack.customer },
  { id: "city", label: he.pack.city },
];

export default function PackPage() {
  return (
    <ScreenGate screen="pack">
      <PackStation />
    </ScreenGate>
  );
}

function PackStation() {
  const router = useRouter();
  const { prompt, toast } = useFeedback();
  const basketRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<PackRow[]>([]);
  const [basketBarcode, setBasketBarcode] = useState(getLastBasketBarcode);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const { search, setSearch, values, setValue } = useTableFilters();

  useEffect(() => {
    fetch("/api/pack/queue")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setRows(data.orders);
        setSelectedId((current) => current ?? data.orders[0]?.id ?? null);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  async function start(barcode: string) {
    const code = barcode.trim();
    if (!code) return;
    setBusy(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      setLastBasketBarcode(code);
      const res = await fetch("/api/pack/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ basketBarcode: code }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      if (!data.task?.id) throw new Error(he.common.error);
      toast(he.pack.load, "success");
      router.push(`/pack/${data.task.id}`);
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      toast(humanError(aborted ? he.common.error : err instanceof Error ? err.message : he.common.error), "error");
      setBusy(false);
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function scanBasket() {
    const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
    const typed = await prompt({
      title: he.pick.basketPromptTitle,
      body: he.pick.basketPromptBody,
      label: he.pack.basket,
      defaultValue: selected?.basketBarcode || basketBarcode,
      confirmLabel: he.pack.open,
    });
    if (!typed) return;
    setBasketBarcode(typed);
    await start(typed);
  }

  const visible = rows.filter((row) =>
    matchesTableFilters(
      `${row.externalId} ${row.basketBarcode} ${row.recipientName} ${row.shipCity}`,
      search,
      [
        { query: values.order ?? "", text: row.externalId },
        { query: values.basket ?? "", text: row.basketBarcode },
        { query: values.customer ?? "", text: row.recipientName },
        { query: values.city ?? "", text: row.shipCity },
      ],
    ),
  );
  const selected = visible.find((row) => row.id === selectedId) ?? visible[0] ?? null;

  return (
    <Page className="pack-station">
      <PageHeader title={he.pack.title} subtitle={he.pack.subtitle} />

      {loading && <WaitingNotice />}
      {busy && <WaitingNotice compact label={he.common.waiting} />}

      <h2 className="text-xl font-bold">{he.pack.queue}</h2>
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        fields={packFilters}
        values={values}
        onValueChange={setValue}
      />
      {!loading && (
        <DataTable
          rows={visible}
          empty={he.pack.empty}
          columns={[
            { header: he.pack.order, cell: (row) => <Ltr><span className="order-id">{row.externalId}</span></Ltr> },
            { header: he.pack.basket, cell: (row) => <Ltr>{row.basketBarcode}</Ltr> },
            { header: he.pack.customer, cell: (row) => row.recipientName },
            { header: he.pack.city, cell: (row) => row.shipCity },
            {
              header: he.pack.open,
              cell: (row) => (
                <RowButton
                  icon="pack"
                  tone="violet"
                  disabled={busy}
                  onClick={() => {
                    setSelectedId(row.id);
                    setBasketBarcode(row.basketBarcode);
                    void start(row.basketBarcode);
                  }}
                >
                  {he.pack.open}
                </RowButton>
              ),
            },
          ]}
        />
      )}

      <div className="pack-station-scan handheld-actions">
        <label className="block text-sm font-medium">
          {he.pack.basket}
          <input
            ref={basketRef}
            value={basketBarcode}
            onChange={(e) => setBasketBarcode(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            onMouseUp={(e) => {
              e.preventDefault();
              e.currentTarget.select();
            }}
            className="floor-input mt-1 w-full"
            autoFocus
          />
        </label>
        <FloorButton
          icon="scan"
          className="w-full"
          disabled={busy || (!basketBarcode.trim() && !selected)}
          onClick={() => {
            if (basketBarcode.trim()) void start(basketBarcode);
            else void scanBasket();
          }}
        >
          {selected
            ? `${he.pick.scanBasketFor} ${selected.externalId}`
            : he.pack.open}
        </FloorButton>
        <p className="text-center text-sm text-[var(--text-muted)]">{he.pick.chooseThenScan}</p>
      </div>
    </Page>
  );
}

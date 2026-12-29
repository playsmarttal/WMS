"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DataTable, RowButton } from "@/components/data-table";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { FloorButton } from "@/components/floor-button";
import { OrderDetailOverlay } from "@/components/order-detail";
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
  packTaskId: string | null;
  packing: boolean;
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
  const { prompt, confirm, toast } = useFeedback();
  const basketRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<PackRow[]>([]);
  const [basketBarcode, setBasketBarcode] = useState(getLastBasketBarcode);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const { search, setSearch, values, setValue } = useTableFilters();

  async function loadQueue() {
    const res = await fetch("/api/pack/queue");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? he.common.error);
    setRows(data.orders);
    setSelectedId((current) => current ?? data.orders[0]?.id ?? null);
  }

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
    function refresh() {
      void loadQueue().catch((err: Error) => toast(humanError(err.message), "error"));
    }
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [toast]);

  async function start(barcode: string, orderId?: string) {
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
        body: JSON.stringify({ basketBarcode: code, orderId }),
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
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
    }
  }

  async function returnToQueue(taskId: string) {
    const ok = await confirm({
      title: he.pack.cancelTitle,
      body: he.pack.cancelBody,
      confirmLabel: he.pack.cancelConfirm,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pack/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packTaskId: taskId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.pack.cancelDone, "success");
      await loadQueue();
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
    } finally {
      setBusy(false);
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
          resetKey={JSON.stringify([search, values])}
          empty={he.pack.empty}
          onRowClick={(row) => setOpenOrderId(row.id)}
          columns={[
            { header: he.pack.order, cell: (row) => <Ltr><span className="order-id">{row.externalId}</span></Ltr> },
            { header: he.pack.basket, cell: (row) => <Ltr>{row.basketBarcode}</Ltr> },
            { header: he.pack.customer, cell: (row) => row.recipientName },
            { header: he.pack.city, cell: (row) => row.shipCity },
            {
              header: he.pack.open,
              cell: (row) => (
                <div className="flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
                  <RowButton
                    icon="pack"
                    tone="violet"
                    disabled={busy}
                    onClick={() => {
                      setSelectedId(row.id);
                      setBasketBarcode(row.basketBarcode);
                      if (row.packing && row.packTaskId) router.push(`/pack/${row.packTaskId}`);
                      else void start(row.basketBarcode, row.id);
                    }}
                  >
                    {row.packing ? he.pack.continuePack : he.pack.open}
                  </RowButton>
                  {row.packing && row.packTaskId && (
                    <RowButton
                      icon="cancel"
                      tone="orange"
                      disabled={busy}
                      onClick={() => void returnToQueue(row.packTaskId!)}
                    >
                      {he.pack.cancel}
                    </RowButton>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
      <OrderDetailOverlay orderId={openOrderId} onClose={() => setOpenOrderId(null)} />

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

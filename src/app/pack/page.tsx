"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable, RowButton } from "@/components/data-table";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { FloorButton } from "@/components/floor-button";
import { ScreenGate } from "@/components/screen-gate";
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
  const { toast } = useFeedback();
  const [rows, setRows] = useState<PackRow[]>([]);
  const [basketBarcode, setBasketBarcode] = useState(getLastBasketBarcode);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const { search, setSearch, values, setValue } = useTableFilters();

  useEffect(() => {
    setBasketBarcode(getLastBasketBarcode());
    fetch("/api/pack/queue")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setRows(data.orders);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  async function start(barcode: string) {
    const code = barcode.trim();
    if (!code) return;
    setBusy(true);
    try {
      setLastBasketBarcode(code);
      const res = await fetch("/api/pack/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ basketBarcode: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.pack.load, "success");
      router.push(`/pack/${data.task.id}`);
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
      setBusy(false);
    }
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

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.pack.title}</h1>
      <p className="mt-2 text-zinc-600">{he.pack.subtitle}</p>

      <form
        className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void start(basketBarcode);
        }}
      >
        <label className="block flex-1 text-sm font-medium text-zinc-700">
          {he.pack.basket}
          <input
            value={basketBarcode}
            onChange={(e) => setBasketBarcode(e.target.value)}
            className="floor-input mt-1 w-full"
            autoFocus
          />
        </label>
        <FloorButton
          type="submit"
          icon="pack"
          tone="violet"
          disabled={busy || !basketBarcode.trim()}
        >
          {busy ? he.common.waitingTitle : he.pack.load}
        </FloorButton>
      </form>

      {(loading || busy) && <WaitingNotice />}

      <h2 className="mt-8 text-xl font-semibold">{he.pack.queue}</h2>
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
            { header: he.pack.order, cell: (row) => row.externalId, className: "font-semibold" },
            { header: he.pack.basket, cell: (row) => row.basketBarcode, className: "font-mono" },
            { header: he.pack.customer, cell: (row) => row.recipientName },
            { header: he.pack.city, cell: (row) => row.shipCity },
            {
              header: he.pack.open,
              cell: (row) => (
                <RowButton
                  icon="pack"
                  tone="violet"
                  disabled={busy}
                  onClick={() => void start(row.basketBarcode)}
                >
                  {he.pack.open}
                </RowButton>
              ),
            },
          ]}
        />
      )}
    </main>
  );
}

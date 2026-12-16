"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/components/data-table";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { ScreenGate } from "@/components/screen-gate";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { matchesTableFilters } from "@/domain/table-filters";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

type StockRow = {
  productId: string;
  sku: string;
  description: string;
  onHand: number;
  reserved: number;
  available: number;
  stockAgeDays: number | null;
  recommendedAge: string | null;
  consumerPrice: string;
  storePrice: string | null;
};

function ageGroup(row: StockRow) {
  const age = row.recommendedAge?.trim();
  return age ? age : "—";
}

function daysInWarehouse(row: StockRow) {
  return row.stockAgeDays == null ? "—" : String(row.stockAgeDays);
}

const stockFilters: ColumnFilter[] = [
  { id: "sku", label: he.stock.sku },
  { id: "description", label: he.stock.description },
  { id: "age", label: he.stock.age, dir: "ltr" },
  { id: "daysInWarehouse", label: he.stock.daysInWarehouse },
];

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
  const { search, setSearch, values, setValue } = useTableFilters();

  useEffect(() => {
    fetch("/api/stock")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setStock(data.stock);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  const rows = stock
    .filter((row) =>
      matchesTableFilters(`${row.sku} ${row.description}`, search, [
        { query: values.sku ?? "", text: row.sku },
        { query: values.description ?? "", text: row.description },
        { query: values.age ?? "", text: ageGroup(row) },
        { query: values.daysInWarehouse ?? "", text: daysInWarehouse(row) },
      ]),
    )
    .map((row) => ({ ...row, id: row.productId }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.stock.title}</h1>
      <p className="mt-1 text-zinc-600">{he.stock.subtitle}</p>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        fields={stockFilters}
        values={values}
        onValueChange={setValue}
      />

      {loading && <WaitingNotice />}

      {!loading && (
        <DataTable
          rows={rows}
          empty={he.stock.empty}
          columns={[
            { header: he.stock.sku, cell: (row) => row.sku, className: "font-semibold" },
            { header: he.stock.description, cell: (row) => row.description },
            { header: he.stock.onHand, cell: (row) => row.onHand, className: "tabular-nums" },
            { header: he.stock.reserved, cell: (row) => row.reserved, className: "tabular-nums" },
            { header: he.stock.available, cell: (row) => row.available, className: "tabular-nums font-semibold" },
            {
              header: he.stock.age,
              cell: (row) => <span dir="ltr">{ageGroup(row)}</span>,
            },
            {
              header: he.stock.daysInWarehouse,
              cell: (row) => daysInWarehouse(row),
              className: "tabular-nums",
            },
            {
              header: he.stock.consumer,
              cell: (row) => `₪${row.consumerPrice}`,
              className: "tabular-nums",
            },
            {
              header: he.stock.store,
              cell: (row) => (row.storePrice ? `₪${row.storePrice}` : "—"),
              className: "tabular-nums",
            },
          ]}
        />
      )}
    </main>
  );
}

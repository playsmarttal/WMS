"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/components/data-table";
import { ScreenGate } from "@/components/screen-gate";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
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
  const [q, setQ] = useState("");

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

  const query = q.trim();
  const rows = stock
    .filter((row) => {
      if (!query) return true;
      return `${row.sku} ${row.description}`.includes(query);
    })
    .map((row) => ({ ...row, id: row.productId }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.stock.title}</h1>
      <p className="mt-1 text-zinc-600">{he.stock.subtitle}</p>

      <label className="mt-5 block text-sm font-medium text-zinc-700">
        {he.stock.search}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="mt-1 min-h-14 w-full max-w-md rounded-xl border-2 border-zinc-300 px-3 text-lg"
        />
      </label>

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
              cell: (row) =>
                row.stockAgeDays == null
                  ? "—"
                  : row.recommendedAge
                    ? `${row.stockAgeDays} · ${row.recommendedAge}`
                    : String(row.stockAgeDays),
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

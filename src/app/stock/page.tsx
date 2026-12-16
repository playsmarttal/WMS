"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";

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
  const [stock, setStock] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/stock")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Failed");
        setStock(d.stock);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{he.stock.title}</h1>
          <p className="mt-1 text-zinc-600">{he.stock.subtitle}</p>
        </div>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          {he.home}
        </Link>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      {loading && <WaitingNotice />}

      <ul className="mt-6 space-y-3">
        {stock.map((row) => (
          <li
            key={row.productId}
            className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
          >
            <div className="font-medium">
              {row.sku} · {row.description}
            </div>
            <div className="mt-1 text-sm text-zinc-600">
              {he.stock.onHand}: {row.onHand} · שמור: {row.reserved} · זמין:{" "}
              {row.available}
              {row.stockAgeDays != null
                ? ` · ${he.stock.age}: ${row.stockAgeDays}`
                : ""}
              {row.recommendedAge ? ` · גיל מומלץ: ${row.recommendedAge}` : ""}
            </div>
            <div className="mt-1 text-sm text-zinc-500">
              צרכן ₪{row.consumerPrice}
              {row.storePrice ? ` · חנות ₪${row.storePrice}` : ""}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

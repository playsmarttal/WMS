"use client";

import { useEffect, useState } from "react";

type QueueOrder = {
  id: string;
  externalId: string;
  type: "standard" | "same_day";
  status: string;
  recipientName: string;
  shipCity: string;
  notes: string | null;
};

export default function PickPage() {
  const [orders, setOrders] = useState<QueueOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/pick/queue")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed to load queue");
        setOrders(data.orders);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <h1 className="text-2xl font-semibold">תור ליקוט</h1>
      <p className="mt-2 text-zinc-600">
        הזמנות ממתינות לליקוט. אותו-יום מופיע בראש התור.
      </p>

      {loading && <p className="mt-6 text-zinc-500">טוען…</p>}
      {error && (
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      <ul className="mt-6 space-y-3">
        {orders.map((order) => (
          <li
            key={order.id}
            className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-lg font-medium">{order.externalId}</div>
                <div className="text-sm text-zinc-600">
                  {order.recipientName} · {order.shipCity}
                </div>
                {order.notes && (
                  <div className="mt-1 text-sm text-amber-700">{order.notes}</div>
                )}
              </div>
              {order.type === "same_day" && (
                <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-800">
                  אותו יום
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>

      {!loading && !error && orders.length === 0 && (
        <p className="mt-6 text-zinc-500">אין הזמנות ממתינות. הריצו npm run db:seed</p>
      )}
    </main>
  );
}

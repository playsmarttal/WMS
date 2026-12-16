"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { getLastBasketBarcode, setLastBasketBarcode } from "@/lib/prefs";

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
  const router = useRouter();
  const { prompt, toast } = useFeedback();
  const [orders, setOrders] = useState<QueueOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);

  function load() {
    setLoading(true);
    fetch("/api/pick/queue")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed to load queue");
        setOrders(data.orders);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function startOrder(orderId: string) {
    const basketBarcode = await prompt({
      title: "סריקת סלסלה",
      body: "סרוק או הזן את ברקוד הסלסלה להתחלת ליקוט.",
      label: "ברקוד סלסלה",
      defaultValue: getLastBasketBarcode(),
      confirmLabel: "התחל",
    });
    if (!basketBarcode) return;
    setLastBasketBarcode(basketBarcode);
    setStartingId(orderId);
    setError(null);
    try {
      const res = await fetch("/api/pick/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, basketBarcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Start failed");
      toast("ליקוט התחיל", "success");
      router.push(`/pick/${data.task.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Start failed";
      setError(message);
      toast(message, "error");
      setStartingId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">תור ליקוט</h1>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          בית
        </Link>
      </div>
      <p className="mt-2 text-zinc-600">
        הזמנות ממתינות לליקוט. אותו-יום מופיע בראש התור.
      </p>

      {loading && <WaitingNotice />}
      {startingId && <WaitingNotice />}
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
              <div className="flex flex-col items-end gap-2">
                {order.type === "same_day" && (
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-800">
                    אותו יום
                  </span>
                )}
                <button
                  type="button"
                  disabled={startingId === order.id}
                  onClick={() => void startOrder(order.id)}
                  className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {startingId === order.id ? he.common.waiting : "התחל ליקוט"}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {!loading && !error && orders.length === 0 && (
        <p className="mt-6 text-zinc-500">אין הזמנות ממתינות.</p>
      )}
    </main>
  );
}

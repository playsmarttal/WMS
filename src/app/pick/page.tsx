"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable, RowButton } from "@/components/data-table";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { ScreenGate } from "@/components/screen-gate";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { matchesTableFilters } from "@/domain/table-filters";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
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

const pickFilters: ColumnFilter[] = [
  { id: "order", label: he.pick.order },
  { id: "customer", label: he.pick.customer },
  { id: "city", label: he.pick.city },
  {
    id: "kind",
    label: he.pick.kind,
    options: [
      { value: "same_day", label: he.pick.sameDay },
      { value: "standard", label: he.pick.standard },
    ],
  },
  { id: "notes", label: he.pick.notes },
];

export default function PickPage() {
  return (
    <ScreenGate screen="pick">
      <PickQueue />
    </ScreenGate>
  );
}

function PickQueue() {
  const router = useRouter();
  const { prompt, toast } = useFeedback();
  const [orders, setOrders] = useState<QueueOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const { search, setSearch, values, setValue } = useTableFilters();

  function load() {
    setLoading(true);
    fetch("/api/pick/queue")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setOrders(data.orders);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function startOrder(orderId: string) {
    const basketBarcode = await prompt({
      title: "סריקת סלסלה",
      body: "סרוק או הזן את ברקוד הסלסלה להתחלת ליקוט.",
      label: he.pick.basket,
      defaultValue: getLastBasketBarcode(),
      confirmLabel: he.pick.start,
    });
    if (!basketBarcode) return;
    setLastBasketBarcode(basketBarcode);
    setStartingId(orderId);
    try {
      const res = await fetch("/api/pick/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, basketBarcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.pick.done, "success");
      router.push(`/pick/${data.task.id}`);
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
      setStartingId(null);
    }
  }

  const rows = orders.filter((order) => {
    const kind = order.type === "same_day" ? he.pick.sameDay : he.pick.standard;
    return matchesTableFilters(
      `${order.externalId} ${order.recipientName} ${order.shipCity} ${kind} ${order.notes ?? ""}`,
      search,
      [
        { query: values.order ?? "", text: order.externalId },
        { query: values.customer ?? "", text: order.recipientName },
        { query: values.city ?? "", text: order.shipCity },
        { query: values.kind ?? "", text: order.type, exact: true },
        { query: values.notes ?? "", text: order.notes ?? "" },
      ],
    );
  });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.pick.title}</h1>
      <p className="mt-2 text-zinc-600">{he.pick.subtitle}</p>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        fields={pickFilters}
        values={values}
        onValueChange={setValue}
      />

      {loading && <WaitingNotice />}
      {startingId && <WaitingNotice />}

      {!loading && (
        <DataTable
          rows={rows}
          empty={he.pick.empty}
          columns={[
            { header: he.pick.order, cell: (order) => order.externalId, className: "font-semibold" },
            { header: he.pick.customer, cell: (order) => order.recipientName },
            { header: he.pick.city, cell: (order) => order.shipCity },
            {
              header: he.pick.kind,
              cell: (order) =>
                order.type === "same_day" ? (
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-sm font-bold text-orange-900">
                    {he.pick.sameDay}
                  </span>
                ) : (
                  he.pick.standard
                ),
            },
            { header: he.pick.notes, cell: (order) => order.notes || "—" },
            {
              header: he.pick.start,
              cell: (order) => (
                <RowButton
                  icon="pick"
                  tone="orange"
                  disabled={startingId === order.id}
                  onClick={() => void startOrder(order.id)}
                >
                  {startingId === order.id ? he.common.waitingTitle : he.pick.start}
                </RowButton>
              ),
            },
          ]}
        />
      )}
    </main>
  );
}

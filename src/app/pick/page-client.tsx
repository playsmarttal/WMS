"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { OrderDetailOverlay } from "@/components/order-detail";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Chip, Ltr, Page, PageHeader, ScanPanel } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { getLastBasketBarcode, setLastBasketBarcode } from "@/lib/prefs";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

type QueueOrder = {
  id: string;
  externalId: string;
  type: "standard" | "same_day";
  status: string;
  recipientName: string;
  shipCity: string;
  notes: string | null;
  createdAt: string;
  unitCount?: number;
  skuCount?: number;
};

type OpenPick = {
  taskId: string;
  externalId: string;
  basketBarcode: string | null;
  pickerName: string | null;
  pickedUnits: number;
  expectedUnits: number;
  mine: boolean;
};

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
  const [openPicks, setOpenPicks] = useState<OpenPick[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sameDayOnly, setSameDayOnly] = useState(false);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/pick/queue")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setOrders(data.orders);
        setOpenPicks(data.openPicks ?? []);
        setSelectedId((current) => current ?? data.orders[0]?.id ?? null);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  async function startOrder(orderId: string) {
    const basketBarcode = await prompt({
      title: he.pick.basketPromptTitle,
      body: he.pick.basketPromptBody,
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
      toast(he.pick.started, "success");
      router.push(`/pick/${data.task.id}`);
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
    } finally {
      // The framework keeps this page alive after leaving it, so the flag has to be cleared here.
      setStartingId(null);
    }
  }

  const sameDayCount = orders.filter((order) => order.type === "same_day").length;
  const rows = sameDayOnly ? orders.filter((order) => order.type === "same_day") : orders;
  const selected = rows.find((order) => order.id === selectedId) ?? rows[0] ?? null;

  return (
    <Page>
      <PageHeader title={he.pick.title} subtitle={he.pick.subtitle} />

      <div className="flex flex-wrap gap-2">
        <Chip active={!sameDayOnly} onClick={() => setSameDayOnly(false)}>
          {he.pick.allOrders} · {orders.length}
        </Chip>
        <Chip active={sameDayOnly} onClick={() => setSameDayOnly(true)}>
          {he.pick.sameDay} · {sameDayCount}
        </Chip>
      </div>

      {loading && <WaitingNotice />}
      {startingId && <WaitingNotice compact />}

      {openPicks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">
            {he.pick.openPicks} · {openPicks.length}
          </h2>
          {openPicks.map((pick) => (
            <Link key={pick.taskId} href={`/pick/${pick.taskId}`} className="pick-card selected block">
              <div className="flex items-start justify-between gap-3">
                <Ltr>
                  <span className="order-id text-lg">#{pick.externalId}</span>
                </Ltr>
                <Badge tone="info">
                  {he.pick.pickedOf
                    .replace("{picked}", String(pick.pickedUnits))
                    .replace("{total}", String(pick.expectedUnits))}
                </Badge>
              </div>
              <p className="page-sub">
                {he.pick.basket} <Ltr>{pick.basketBarcode ?? "—"}</Ltr>
                {!pick.mine && pick.pickerName
                  ? ` · ${he.pick.pickedBy.replace("{name}", pick.pickerName)}`
                  : ""}
              </p>
              <p className="mt-3 text-sm font-bold text-[var(--primary)]">{he.pick.resume}</p>
            </Link>
          ))}
        </section>
      )}

      <section className={`space-y-3 ${openPicks.length > 0 ? "border-t border-[var(--border)] pt-4" : ""}`}>
        <h2 className="text-lg font-bold">
          {he.pick.waitingOrders} · {rows.length}
        </h2>
        {!loading && rows.length === 0 && <p className="page-sub">{he.pick.empty}</p>}
        {rows.map((order) => {
          const stamp = formatWarehouseStamp(order.createdAt);
          const selectedCard = selected?.id === order.id;
          return (
            <button
              key={order.id}
              type="button"
              className={`pick-card ${selectedCard ? "selected" : ""}`}
              onClick={() => setSelectedId(order.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <Ltr>
                  <span
                    className="order-id text-lg"
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpenOrderId(order.id);
                    }}
                  >
                    #{order.externalId}
                  </span>
                </Ltr>
                <Badge tone={order.type === "same_day" ? "warning" : "neutral"}>
                  {order.type === "same_day" ? he.pick.sameDay : he.pick.standard}
                </Badge>
              </div>
              <p className="page-sub">
                {order.unitCount ?? 0} {he.pick.unitsCount} · {order.skuCount ?? 0} {he.pick.skusCount} ·{" "}
                <Ltr>{stamp.time}</Ltr>
              </p>
              {selectedCard && (
                <p className="mt-3 text-sm font-bold text-[var(--primary)]">{he.pick.basketRequired}</p>
              )}
            </button>
          );
        })}
      </section>

      <ScanPanel title={he.pick.routeTitle} hint={he.pick.routeHint} />

      {selected && (
        <div className="handheld-actions">
          <FloorButton
            icon="scan"
            className="w-full"
            disabled={startingId === selected.id}
            onClick={() => void startOrder(selected.id)}
          >
            {he.pick.scanBasketFor} {selected.externalId}
          </FloorButton>
          <p className="text-center text-sm text-[var(--text-muted)]">{he.pick.chooseThenScan}</p>
        </div>
      )}
      <OrderDetailOverlay orderId={openOrderId} onClose={() => setOpenOrderId(null)} />
    </Page>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { OrderDetailOverlay } from "@/components/order-detail";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Chip, Ltr, Page, PageHeader } from "@/components/ui";
import { StatusLink } from "@/components/status-link";
import { WaitingNotice } from "@/components/waiting-notice";
import { statusOrder } from "@/domain/status-tone";
import { he } from "@/i18n/he";
import { shopPublicUrl } from "@/lib/shop-url";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

type OrderRow = {
  id: string;
  externalId: string;
  status: string;
  type: string;
  recipientName: string;
  shipCity?: string;
  channelName: string;
  unitCount?: number;
  createdAt: string;
};

const CHANNELS: Record<string, string> = {
  website: he.orders.sourceWebsite,
  sales_agent: he.orders.sourceSales,
  bug: he.orders.sourceBug,
  mirakl: he.orders.sourceMirakl,
};

function channelLabel(name: string) {
  return CHANNELS[name] ?? name;
}

export default function DeskPage() {
  return (
    <ScreenGate screen="orders">
      <OrdersDesk />
    </ScreenGate>
  );
}

function OrdersDesk() {
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState("");
  const [delivery, setDelivery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/mvp?view=orders")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setRows(data.rows ?? []);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const counts = useMemo(() => {
    const list = rows ?? [];
    return {
      all: list.length,
      pick: list.filter((row) => row.status === "waiting_for_picking" || row.status === "in_picking").length,
      pack: list.filter((row) => row.status === "waiting_for_packing" || row.status === "in_packing").length,
      exceptions: list.filter((row) => row.status === "on_hold" || row.status === "awaiting_stock").length,
      handover: list.filter((row) => row.status === "labeled").length,
    };
  }, [rows]);

  const visible = (rows ?? []).filter((row) => {
    const hay = `${row.externalId} ${row.shipCity ?? ""} ${row.recipientName}`.toLowerCase();
    if (search && !hay.includes(search.trim().toLowerCase())) return false;
    if (source && row.channelName !== source) return false;
    if (delivery && row.type !== delivery) return false;
    if (status === "pick") return row.status === "waiting_for_picking" || row.status === "in_picking";
    if (status === "pack") return row.status === "waiting_for_packing" || row.status === "in_packing";
    if (status === "exceptions") return row.status === "on_hold" || row.status === "awaiting_stock";
    if (status === "handover") return row.status === "labeled";
    return true;
  });
  const { pageRows, pager, th } = useSortedPages(
    visible,
    {
      order: (row) => row.externalId,
      city: (row) => row.shipCity ?? row.recipientName,
      status: (row) => statusOrder(row.status),
      source: (row) => channelLabel(row.channelName),
      delivery: (row) => (row.type === "same_day" ? he.ops.today : he.ops.regular),
      items: (row) => row.unitCount ?? 0,
      received: (row) => row.createdAt,
    },
    { first: "received:desc", resetKey: JSON.stringify([search, status, source, delivery]) },
  );

  return (
    <Page>
      <PageHeader
        title={he.mvp.deskTitle}
        subtitle={he.mvp.deskSubtitle}
        action={
          <a href={shopPublicUrl()} className="btn btn-primary">
            <Icon name="plus" size={18} />
            {he.mvp.newOrder}
          </a>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="search-field max-w-sm">
          <Icon name="search" size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={he.mvp.searchOrder}
          />
        </label>
        <select className="field max-w-48" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">{he.mvp.allSources}</option>
          <option value="website">{he.orders.sourceWebsite}</option>
          <option value="sales_agent">{he.orders.sourceSales}</option>
          <option value="bug">{he.orders.sourceBug}</option>
          <option value="mirakl">{he.orders.sourceMirakl}</option>
        </select>
        <select className="field max-w-48" value={delivery} onChange={(event) => setDelivery(event.target.value)}>
          <option value="">{he.mvp.allDelivery}</option>
          <option value="same_day">{he.pick.sameDay}</option>
          <option value="standard">{he.pick.standard}</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        <Chip active={status === "all"} onClick={() => setStatus("all")}>
          {he.mvp.allOrders} · {counts.all}
        </Chip>
        <Chip active={status === "pick"} onClick={() => setStatus("pick")}>
          {he.mvp.forPick} · {counts.pick}
        </Chip>
        <Chip active={status === "pack"} onClick={() => setStatus("pack")}>
          {he.mvp.packing} · {counts.pack}
        </Chip>
        <Chip active={status === "exceptions"} onClick={() => setStatus("exceptions")}>
          {he.mvp.exceptions} · {counts.exceptions}
        </Chip>
        <Chip active={status === "handover"} onClick={() => setStatus("handover")}>
          {he.mvp.inHandover} · {counts.handover}
        </Chip>
      </div>

      {rows === null && !error && <WaitingNotice />}
      {error && <p className="banner banner-danger">{error}</p>}

      {rows && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {th("order", he.ops.order)}
                {th("city", he.mvp.destCity)}
                {th("status", he.ops.status)}
                {th("source", he.orders.source)}
                {th("delivery", he.mvp.delivery)}
                {th("items", he.mvp.items)}
                {th("received", he.mvp.receivedAt)}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={7}>{he.mvp.empty}</td>
                </tr>
              )}
              {pageRows.map((row) => {
                const stamp = formatWarehouseStamp(row.createdAt);
                return (
                  <tr
                    key={row.id}
                    className="clickable-row"
                    onClick={() => setOpenOrderId(row.id)}
                  >
                    <td>
                      <Ltr><span className="order-id">#{row.externalId}</span></Ltr>
                    </td>
                    <td>{row.shipCity ?? row.recipientName}</td>
                    <td>
                      <StatusLink status={row.status} />
                    </td>
                    <td>{channelLabel(row.channelName)}</td>
                    <td>
                      {row.type === "same_day" ? (
                        <Badge tone="warning">{he.ops.today}</Badge>
                      ) : (
                        he.ops.regular
                      )}
                    </td>
                    <td>{row.unitCount ?? 0}</td>
                    <td>
                      <Ltr>{stamp.time}</Ltr>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pager}
        </div>
      )}
      <OrderDetailOverlay orderId={openOrderId} onClose={() => setOpenOrderId(null)} />
    </Page>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Overlay } from "@/components/overlay";
import { Badge, Ltr, StatusBadge } from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

type OrderDetail = {
  id: string;
  externalId: string;
  status: string;
  type: string;
  recipientName: string;
  /** Pickers do not receive the address or the sales channel. */
  recipientPhone?: string;
  /** Only operations, sales and admins receive this. */
  recipientEmail?: string | null;
  shipStreet?: string;
  shipHouseNumber?: string | null;
  shipCity: string;
  notes: string | null;
  deliveryMethod: string;
  deliveryInstruction: string | null;
  channelName?: string;
  createdAt: string;
  lines: Array<{
    id: string;
    sku: string;
    description: string;
    quantity: number;
    type: string;
  }>;
  history: Array<{ status: string; createdAt: string }>;
};

export function OrderDetailOverlay({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  if (!orderId) return null;
  return <OrderDetailBody key={orderId} orderId={orderId} onClose={onClose} />;
}

function OrderDetailBody({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    fetch(`/api/orders/${orderId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        if (!stop) setDetail(data.order);
      })
      .catch((err: Error) => {
        if (!stop) setError(humanError(err.message));
      });
    return () => {
      stop = true;
    };
  }, [orderId]);

  const stamp = detail ? formatWarehouseStamp(detail.createdAt) : null;

  return (
    <Overlay title={detail ? `${he.ops.order} #${detail.externalId}` : he.ops.order} onClose={onClose}>
      {error && <p className="banner banner-danger">{error}</p>}
      {!detail && !error && <WaitingNotice compact />}
      {detail && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={detail.status} />
            <Badge tone={detail.type === "same_day" ? "warning" : "neutral"}>
              {detail.type === "same_day" ? he.ops.today : he.ops.regular}
            </Badge>
            {detail.channelName && <span className="page-sub">{detail.channelName}</span>}
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[var(--text-muted)]">{he.pack.customer}</dt>
              <dd className="font-bold">{detail.recipientName}</dd>
            </div>
            {detail.recipientPhone && (
              <div>
                <dt className="text-[var(--text-muted)]">{he.mvp.phone}</dt>
                <dd>
                  <a className="underline" href={`tel:${detail.recipientPhone}`}>
                    <Ltr>{detail.recipientPhone}</Ltr>
                  </a>
                </dd>
              </div>
            )}
            {detail.recipientEmail && (
              <div>
                <dt className="text-[var(--text-muted)]">{he.mvp.email}</dt>
                <dd className="break-words">
                  <a className="underline" href={`mailto:${detail.recipientEmail}`}>
                    <Ltr>{detail.recipientEmail}</Ltr>
                  </a>
                </dd>
              </div>
            )}
            <div>
              <dt className="text-[var(--text-muted)]">{he.mvp.destCity}</dt>
              <dd className="font-bold">
                {detail.shipStreet && `${detail.shipStreet} ${detail.shipHouseNumber ?? ""} · `}
                {detail.shipCity}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{he.mvp.receivedAt}</dt>
              <dd>
                <Ltr>
                  {stamp?.date} {stamp?.time}
                </Ltr>
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{he.pack.deliveryMethod}</dt>
              <dd>
                {detail.deliveryMethod === "store_run"
                  ? he.pack.storeRun
                  : detail.deliveryMethod === "self_pickup"
                    ? he.pack.selfPickup
                    : he.pack.courier}
              </dd>
            </div>
          </dl>
          {detail.notes && <p className="banner banner-warning">{detail.notes}</p>}
          {detail.deliveryInstruction && <p className="page-sub">{detail.deliveryInstruction}</p>}
          <div>
            <h3 className="mb-2 font-bold">{he.mvp.items}</h3>
            <ul className="space-y-2">
              {detail.lines.map((line) => (
                <li key={line.id} className="flex items-start justify-between gap-3 border-t border-[var(--border)] pt-2">
                  <div>
                    <div className="font-bold">{line.description}</div>
                    <div className="page-sub">
                      <Ltr>{line.sku}</Ltr>
                      {line.type === "gift" ? ` · ${he.pack.gift}` : ""}
                    </div>
                  </div>
                  <Ltr>{line.quantity}</Ltr>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 font-bold">{he.ops.status}</h3>
            <ol className="space-y-2">
              {detail.history.map((entry, index) => {
                const when = formatWarehouseStamp(entry.createdAt);
                return (
                  <li key={`${entry.status}-${entry.createdAt}-${index}`} className="flex justify-between gap-3 text-sm">
                    <StatusBadge value={entry.status} />
                    <Ltr>
                      {when.date} {when.time}
                    </Ltr>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
    </Overlay>
  );
}

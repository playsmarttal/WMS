"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FloorButton } from "@/components/floor-button";
import { Icon } from "@/components/icons";
import { FailureSummary } from "@/components/open-failures";
import { OrderDetailOverlay } from "@/components/order-detail";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Banner, Button, Ltr, Page, PageHeader } from "@/components/ui";
import { countMetric, SeriesOverlay } from "@/components/series-overlay";
import { StatusLink } from "@/components/status-link";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { addDays } from "@/domain/forecast";
import { statusOrder } from "@/domain/status-tone";
import { he } from "@/i18n/he";
import type { FailureRow } from "@/lib/failure-text";
import { humanError } from "@/lib/human-error";
import type { Period } from "@/lib/period";
import { formatWarehouseStamp, warehouseDay } from "@/lib/warehouse-time";
import {
  throughputStepsFor,
  type ThroughputBucket,
  type ThroughputStep,
  type ThroughputUnit,
} from "@/domain/throughput";

type HoldKind = "short_pick" | "pack_exception" | "queue";

type Hold = {
  id: string;
  externalId: string;
  recipientName: string;
  shipCity: string;
  channelName: string;
  kind: HoldKind;
  explanation: string | null;
};

type RecentOrder = {
  id: string;
  externalId: string;
  status: string;
  channelName: string;
  shipCity?: string;
  type?: string;
  createdAt: string;
};

function holdTitle(kind: HoldKind) {
  if (kind === "short_pick") return he.audit.actions.pick_short;
  if (kind === "pack_exception") return he.pack.exceptionTitle;
  return he.status.awaiting_stock;
}

function holdTone(kind: HoldKind): "danger" | "warning" | "neutral" {
  if (kind === "short_pick") return "danger";
  if (kind === "pack_exception") return "warning";
  return "neutral";
}

function holdBadge(kind: HoldKind) {
  if (kind === "short_pick") return he.ops.highPriority;
  if (kind === "pack_exception") return he.ops.needsAction;
  return he.lineStatus.in_progress;
}

function releaseLabel(kind: HoldKind) {
  if (kind === "short_pick") return he.ops.releasePack;
  if (kind === "pack_exception") return he.ops.releasePacking;
  return he.ops.releaseQueue;
}

export default function OpsPage() {
  return (
    <ScreenGate screen="ops">
      <OpsDashboard />
    </ScreenGate>
  );
}

/** One column of the chart. A day opens into its hours; an hour is the smallest step. */
function Bar({ className, onOpen, children }: { className: string; onOpen?: () => void; children: ReactNode }) {
  if (!onOpen) return <div className={className}>{children}</div>;
  return (
    <button type="button" className={className} onClick={onOpen}>
      {children}
    </button>
  );
}

function OpsDashboard() {
  const { prompt, toast } = useFeedback();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [holds, setHolds] = useState<Hold[] | null>(null);
  const [recent, setRecent] = useState<RecentOrder[] | null>(null);
  const [notices, setNotices] = useState<Array<{ id: string; kind: string; subject: string; body: string }>>([]);
  const [deadLetters, setDeadLetters] = useState<FailureRow[]>([]);
  const [canAct, setCanAct] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [throughputUnit, setThroughputUnit] = useState<ThroughputUnit>("hours");
  const [throughputStep, setThroughputStep] = useState<ThroughputStep>(1);
  const [openPeriod, setOpenPeriod] = useState<Period | null>(null);
  const [buckets, setBuckets] = useState<ThroughputBucket[]>([]);

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const [countsRes, holdsRes, noticesRes, throughputRes] = await Promise.all([
          fetch("/api/ops/counts"),
          fetch("/api/ops/holds"),
          fetch("/api/mvp?view=notices"),
          fetch(`/api/ops/throughput?unit=${throughputUnit}&step=${throughputStep}`),
        ]);
        const countsBody = await countsRes.json().catch(() => ({}));
        const holdsBody = await holdsRes.json().catch(() => ({}));
        const noticesBody = await noticesRes.json().catch(() => ({}));
        if (stop) return;
        if (!countsRes.ok) {
          setError(humanError(countsBody.error ?? he.common.error));
        } else {
          setCounts(countsBody.counts ?? {});
          setError(null);
        }
        if (holdsRes.ok) {
          setHolds(holdsBody.holds ?? []);
          setRecent(holdsBody.recent ?? []);
          setCanAct(Boolean(holdsBody.canAct));
        } else if (countsRes.ok) {
          setError(humanError(holdsBody.error ?? he.common.error));
        }
        if (noticesRes.ok) {
          setNotices(noticesBody.messages ?? []);
          setDeadLetters(noticesBody.deadLetters ?? []);
        }
        if (throughputRes.ok) {
          const throughputBody = await throughputRes.json().catch(() => ({}));
          setBuckets(throughputBody.buckets ?? []);
        }
      } catch (err) {
        if (!stop) {
          setError(humanError(err instanceof Error ? err.message : he.common.error));
        }
      } finally {
        /* Keep the current screen in place while the next snapshot arrives. */
      }
    }
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [throughputUnit, throughputStep]);

  async function act(
    orderId: string,
    action: "explain" | "release" | "cancel",
  ) {
    const title =
      action === "cancel"
        ? he.ops.cancelTitle
        : action === "release"
          ? he.ops.releaseTitle
          : he.ops.explainTitle;
    const explanation = await prompt({
      title,
      body: action === "explain" ? he.ops.explainHint : undefined,
      label: he.ops.explainLabel,
      confirmLabel:
        action === "cancel" ? he.ops.cancel : action === "release" ? he.ops.releasePack : he.ops.explain,
    });
    if (!explanation?.trim()) return;
    setBusyId(orderId);
    setError(null);
    try {
      const res = await fetch("/api/ops/holds/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action, explanation: explanation.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      setHolds(data.holds ?? []);
      setRecent(data.recent ?? []);
      setCanAct(true);
      const done =
        action === "cancel"
          ? he.ops.cancelDone
          : action === "release"
            ? he.ops.releaseDone
            : he.ops.explainDone;
      toast(done, "success");
      const countsRes = await fetch("/api/ops/counts");
      const countsBody = await countsRes.json().catch(() => ({}));
      if (countsRes.ok) setCounts(countsBody.counts ?? {});
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
      setError(message);
      toast(message, "error");
    } finally {
      setBusyId(null);
    }
  }

  const waitingPick = (counts?.waiting_for_picking ?? 0) + (counts?.new ?? 0);
  const waitingPack = (counts?.waiting_for_packing ?? 0) + (counts?.in_packing ?? 0);
  const waitingHandover = counts?.labeled ?? 0;
  const exceptions = (counts?.on_hold ?? 0) + (holds?.length ?? 0);
  const { pageRows, pager, th } = useSortedPages(
    recent ?? [],
    {
      order: (row) => row.externalId,
      city: (row) => row.shipCity,
      status: (row) => statusOrder(row.status),
      delivery: (row) => (row.type === "same_day" ? he.ops.today : he.ops.regular),
      updated: (row) => row.createdAt,
    },
    { first: "updated:desc" },
  );
  const sameDay = (recent ?? []).filter((order) => order.type === "same_day").length;
  const maxBucket = Math.max(1, ...buckets.map((row) => row.count));
  const completedToday = (counts?.labeled ?? 0) + (counts?.handed_over ?? 0) + (counts?.handed_to_carrier ?? 0);
  const lastStamp = recent?.[0] ? formatWarehouseStamp(recent[0].createdAt) : null;
  const todayLabel = new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "numeric",
    month: "short",
  }).format(new Date());

  return (
    <Page>
      <PageHeader
        title={he.ops.title}
        subtitle={he.ops.subtitle}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <Button tone="secondary" onClick={() => toast(he.ops.testButtonWorks, "success")}>
              {he.ops.testButton}
            </Button>
            <span className="chip">{he.shell.today} · {todayLabel}</span>
          </div>
        }
      />

      {counts === null && <WaitingNotice />}
      {error && <Banner tone="danger">{error}</Banner>}

      {counts !== null && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <article className="card card-pad">
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm font-bold">{he.ops.waitingPick}</div>
              <span className="kpi-icon kpi-icon-info">
                <Icon name="scan" size={18} />
              </span>
            </div>
            <div className="stat-number">{waitingPick}</div>
            <div className="text-xs font-medium text-[var(--info)]">
              {sameDay} {he.ops.sameDayCount}
            </div>
          </article>
          <article className="card card-pad">
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm font-bold">{he.ops.waitingPack}</div>
              <span className="kpi-icon kpi-icon-info">
                <Icon name="box" size={18} />
              </span>
            </div>
            <div className="stat-number">{waitingPack}</div>
            <div className="text-xs font-medium text-[var(--info)]">
              {counts.in_packing ?? 0} {he.ops.activeStations}
            </div>
          </article>
          <article className="card card-pad">
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm font-bold">{he.ops.waitingHandover}</div>
              <span className="kpi-icon kpi-icon-success">
                <Icon name="truck" size={18} />
              </span>
            </div>
            <div className="stat-number">{waitingHandover}</div>
            <div className="text-xs font-medium text-[var(--success)]">
              {he.ops.nextPickup} 16:30
            </div>
          </article>
          <article className="card card-pad">
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm font-bold">{he.ops.openExceptions}</div>
              <span className="kpi-icon kpi-icon-warning">
                <Icon name="warn" size={18} />
              </span>
            </div>
            <div className="stat-number">{exceptions}</div>
            <div className="text-xs font-medium text-[var(--warning)]">
              {holds?.length ?? 0} {he.ops.highPriority}
            </div>
          </article>
        </div>
      )}

      <div className="two-col">
        <div className="flex flex-col gap-4">
        <CollapsibleCard
          id="throughput"
          title={he.ops.throughput}
          hint={throughputUnit === "days" ? he.ops.throughputHintDays : he.ops.throughputHint}
          action={
            <Badge tone="info">
              {completedToday} {he.ops.completed}
            </Badge>
          }
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`chip ${throughputUnit === "hours" ? "chip-active" : ""}`}
              onClick={() => setThroughputUnit("hours")}
            >
              {he.ops.hours}
            </button>
            <button
              type="button"
              className={`chip ${throughputUnit === "days" ? "chip-active" : ""}`}
              onClick={() => {
                setThroughputUnit("days");
                if (throughputStep < 1) setThroughputStep(1);
              }}
            >
              {he.ops.days}
            </button>
            {throughputStepsFor(throughputUnit).map((step) => (
              <button
                key={step}
                type="button"
                className={`chip ${throughputStep === step ? "chip-active" : ""}`}
                onClick={() => setThroughputStep(step)}
              >
                {he.ops.resolution} {step}
              </button>
            ))}
          </div>
          <div className="chart">
            {buckets.map((row, index) => {
              const dense = buckets.length > 12;
              const showLabel =
                !dense ||
                row.label.endsWith(":00") ||
                /^\d{2}\/\d{2}$/.test(row.label) ||
                index === buckets.length - 1;
              return (
                <Bar
                  key={row.start}
                  className={`chart-col ${showLabel ? "" : "is-muted"}`}
                  onOpen={
                    throughputUnit === "days"
                      ? () => {
                          const from = warehouseDay(new Date(row.start));
                          const last = addDays(from, throughputStep - 1);
                          const today = warehouseDay();
                          setOpenPeriod({ from, to: last > today ? today : last });
                        }
                      : undefined
                  }
                >
                  <span className="text-[11px] font-bold text-[var(--text-muted)]">{row.count}</span>
                  <div
                    className={`chart-bar ${row.count === maxBucket && row.count > 0 ? "hot" : ""}`}
                    style={{ height: `${Math.max(16, (row.count / maxBucket) * 120)}px` }}
                  />
                  <Ltr>
                    <span className="chart-label">{row.label}</span>
                  </Ltr>
                </Bar>
              );
            })}
          </div>
        </CollapsibleCard>

      <CollapsibleCard
        id="recent-orders"
        title={he.ops.recent}
        hint={
          lastStamp && (
            <>
              {he.ops.lastUpdate} <Ltr>{lastStamp.time}</Ltr>
            </>
          )
        }
        action={
          <Link href="/desk" className="btn btn-secondary">
            {he.ops.allOrders}
          </Link>
        }
      >
        {recent && recent.length > 0 && (
          <div className="table-wrap mt-3">
            <table className="data-table">
              <thead>
                <tr>
                  {th("order", he.ops.order)}
                  {th("city", he.ops.destination)}
                  {th("status", he.ops.status)}
                  {th("delivery", he.ops.delivery)}
                  {th("updated", he.ops.updatedAt)}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((order) => {
                  const stamp = formatWarehouseStamp(order.createdAt);
                  return (
                    <tr
                      key={order.id}
                      className="clickable-row"
                      onClick={() => setOpenOrderId(order.id)}
                    >
                      <td>
                        <Ltr><span className="order-id">#{order.externalId}</span></Ltr>
                      </td>
                      <td>{order.shipCity ?? "—"}</td>
                      <td>
                        <StatusLink status={order.status} />
                      </td>
                      <td>
                        {order.type === "same_day" ? (
                          <Badge tone="warning">{he.ops.today}</Badge>
                        ) : (
                          he.ops.regular
                        )}
                      </td>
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
      </CollapsibleCard>
        </div>

        <CollapsibleCard
          id="needs-action"
          title={he.ops.needsAction}
          count={holds?.length}
          hint={he.ops.needsActionHint}
        >
          {holds === null ? (
            <WaitingNotice />
          ) : holds.length === 0 ? (
            <p className="page-sub">{he.ops.holdsEmpty}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {holds.map((hold) => (
                <li key={hold.id} className="border-t border-[var(--border)] pt-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold">{holdTitle(hold.kind)}</div>
                      <div className="page-sub">
                        <button type="button" className="order-id" onClick={() => setOpenOrderId(hold.id)}>
                          <Ltr>{hold.externalId}</Ltr>
                        </button>
                        {" · "}
                        {hold.explanation ?? hold.recipientName}
                      </div>
                    </div>
                    <Badge tone={holdTone(hold.kind)}>{holdBadge(hold.kind)}</Badge>
                  </div>
                  {canAct && (
                    <div className="mt-3 flex flex-col gap-2">
                      <FloorButton
                        icon="check"
                        disabled={busyId === hold.id}
                        onClick={() => void act(hold.id, "release")}
                      >
                        {releaseLabel(hold.kind)}
                      </FloorButton>
                      <FloorButton
                        icon="alert"
                        tone="amber"
                        disabled={busyId === hold.id}
                        onClick={() => void act(hold.id, "explain")}
                      >
                        {he.ops.explain}
                      </FloorButton>
                      <p className="page-sub">{he.ops.explainHint}</p>
                      <FloorButton
                        icon="cancel"
                        tone="danger"
                        disabled={busyId === hold.id}
                        onClick={() => void act(hold.id, "cancel")}
                      >
                        {he.ops.cancel}
                      </FloorButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {notices
            .filter((notice) => notice.kind === "gift_out_of_stock")
            .slice(0, 3)
            .map((notice) => (
              <p key={notice.id} className="banner banner-warning mt-3">
                {notice.subject} · {notice.body}
              </p>
            ))}
          <FailureSummary rows={deadLetters} />
        </CollapsibleCard>
      </div>
      {openPeriod && (
        <SeriesOverlay
          title={he.ops.throughput}
          query="kind=completed"
          metrics={countMetric(he.ops.completed)}
          period={openPeriod}
          onClose={() => setOpenPeriod(null)}
        />
      )}
      <OrderDetailOverlay orderId={openOrderId} onClose={() => setOpenOrderId(null)} />
    </Page>
  );
}

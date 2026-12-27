"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { Icon } from "@/components/icons";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Banner, Ltr, Page, PageHeader, StatusBadge } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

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

function OpsDashboard() {
  const { prompt, toast } = useFeedback();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [holds, setHolds] = useState<Hold[] | null>(null);
  const [recent, setRecent] = useState<RecentOrder[] | null>(null);
  const [notices, setNotices] = useState<Array<{ id: string; kind: string; subject: string; body: string }>>([]);
  const [deadLetters, setDeadLetters] = useState<Array<{ id: string; kind: string; error: string; status: string }>>([]);
  const [canAct, setCanAct] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let stop = false;
    async function load() {
      const slow = window.setTimeout(() => {
        if (!stop) setRefreshing(true);
      }, 300);
      try {
        const [countsRes, holdsRes, noticesRes] = await Promise.all([
          fetch("/api/ops/counts"),
          fetch("/api/ops/holds"),
          fetch("/api/mvp?view=notices"),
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
      } catch (err) {
        if (!stop) {
          setError(humanError(err instanceof Error ? err.message : he.common.error));
        }
      } finally {
        window.clearTimeout(slow);
        if (!stop) setRefreshing(false);
      }
    }
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);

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
      label: he.ops.explainLabel,
      confirmLabel: action === "cancel" ? he.ops.cancel : he.ops.explain,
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
  const sameDay = (recent ?? []).filter((order) => order.type === "same_day").length;
  const hours = [15, 14, 13, 12, 11, 10, 9];
  const hourCounts = hours.map((hour) => {
    const count = (recent ?? []).filter((order) => {
      const stamp = formatWarehouseStamp(order.createdAt);
      return Number(stamp.time.slice(0, 2)) === hour;
    }).length;
    return { hour, count };
  });
  const maxHour = Math.max(1, ...hourCounts.map((row) => row.count));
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
        action={<span className="chip">{he.shell.today} · {todayLabel}</span>}
      />

      {counts === null && <WaitingNotice />}
      {counts !== null && refreshing && (
        <WaitingNotice label={he.common.updating} compact />
      )}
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
        <section className="card card-pad">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{he.ops.throughput}</h2>
              <p className="page-sub">{he.ops.throughputHint}</p>
            </div>
            <Badge tone="info">
              {completedToday} {he.ops.completed}
            </Badge>
          </div>
          <div className="chart">
            {hourCounts.map((row) => (
              <div key={row.hour} className="chart-col">
                <span className="text-[11px] font-bold text-[var(--text-muted)]">{row.count}</span>
                <div
                  className={`chart-bar ${row.count === maxHour && row.count > 0 ? "hot" : ""}`}
                  style={{ height: `${Math.max(16, (row.count / maxHour) * 120)}px` }}
                />
                <Ltr>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {String(row.hour).padStart(2, "0")}:00
                  </span>
                </Ltr>
              </div>
            ))}
          </div>
        </section>

        <section className="card card-pad">
          <h2 className="text-xl font-bold">{he.ops.needsAction}</h2>
          <p className="page-sub">{he.ops.needsActionHint}</p>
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
                        <Ltr>{hold.externalId}</Ltr>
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
            .filter((notice) => notice.kind === "gift_out_of_stock" || notice.kind === "integration_failed")
            .slice(0, 3)
            .map((notice) => (
              <p key={notice.id} className="banner banner-warning mt-3">
                {notice.subject} · {notice.body}
              </p>
            ))}
          {deadLetters
            .filter((row) => row.status === "open")
            .map((row) => (
              <p key={row.id} className="banner banner-danger mt-3">
                {he.mvp.deadLetter} · {row.kind} · {row.error}
              </p>
            ))}
        </section>
      </div>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{he.ops.recent}</h2>
            {lastStamp && (
              <p className="page-sub">
                {he.ops.lastUpdate} <Ltr>{lastStamp.time}</Ltr>
              </p>
            )}
          </div>
          <Link href="/desk" className="btn btn-secondary">
            {he.ops.allOrders}
          </Link>
        </div>
        {recent && recent.length > 0 && (
          <div className="table-wrap mt-3">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{he.ops.order}</th>
                  <th>{he.ops.destination}</th>
                  <th>{he.ops.status}</th>
                  <th>{he.ops.delivery}</th>
                  <th>{he.ops.updatedAt}</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((order) => {
                  const stamp = formatWarehouseStamp(order.createdAt);
                  return (
                    <tr key={order.id}>
                      <td>
                        <Ltr><span className="order-id">#{order.externalId}</span></Ltr>
                      </td>
                      <td>{order.shipCity ?? "—"}</td>
                      <td>
                        <StatusBadge value={order.status} />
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
          </div>
        )}
      </section>
    </Page>
  );
}

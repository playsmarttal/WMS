"use client";

import { useEffect, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { ScreenGate } from "@/components/screen-gate";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

const LABELS = he.status;

const CHANNELS: Record<string, string> = {
  website: he.orders.sourceWebsite,
  sales_agent: he.orders.sourceSales,
  bug: he.orders.sourceBug,
  mirakl: he.orders.sourceMirakl,
};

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
  createdAt: string;
};

function channelLabel(name: string) {
  return CHANNELS[name] ?? name;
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

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{he.ops.title}</h1>
          <p className="mt-2 text-zinc-600">{he.ops.subtitle}</p>
        </div>
      </div>

      {counts === null && <WaitingNotice />}

      {counts !== null && refreshing && (
        <WaitingNotice label={he.common.updating} compact />
      )}

      {error && (
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      {counts !== null && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {Object.entries(LABELS).map(([key, label]) => (
            <div
              key={key}
              className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
            >
              <div className="text-3xl font-semibold tabular-nums">
                {counts[key] ?? 0}
              </div>
              <div className="text-sm text-zinc-600">{label}</div>
            </div>
          ))}
        </div>
      )}

      <section className="mt-10">
        <h2 className="text-xl font-semibold">{he.ops.holdsTitle}</h2>
        <p className="mt-1 text-sm text-zinc-600">{he.ops.holdsHint}</p>
        {holds === null ? (
          <WaitingNotice />
        ) : holds.length === 0 ? (
          <p className="mt-4 text-zinc-600">{he.ops.holdsEmpty}</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {holds.map((hold) => (
              <li
                key={hold.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
              >
                <div className="font-medium">
                  {hold.externalId} · {channelLabel(hold.channelName)}
                </div>
                <div className="text-sm text-zinc-600">
                  {hold.recipientName} · {hold.shipCity}
                </div>
                {hold.explanation && (
                  <p className="mt-2 text-sm">{hold.explanation}</p>
                )}
                {canAct && (
                  <div className="mt-3 flex flex-col gap-2">
                    <FloorButton
                      icon="check"
                      tone="green"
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
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">התראות</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {notices
            .filter((notice) => notice.kind === "gift_out_of_stock" || notice.kind === "integration_failed")
            .slice(0, 8)
            .map((notice) => (
              <li key={notice.id} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                {notice.subject} · {notice.body}
              </li>
            ))}
          {deadLetters
            .filter((row) => row.status === "open")
            .map((row) => (
              <li key={row.id} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                תור כשל · {row.kind} · {row.error}
              </li>
            ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">{he.ops.sourcesTitle}</h2>
        <p className="mt-1 text-sm text-zinc-600">{he.ops.sourcesHint}</p>
        {recent && recent.length > 0 && (
          <table className="mt-4 w-full text-right text-sm">
            <thead>
              <tr className="text-zinc-500">
                <th className="py-2 font-medium">{he.ops.order}</th>
                <th className="py-2 font-medium">{he.ops.channel}</th>
                <th className="py-2 font-medium">{he.ops.status}</th>
                <th className="py-2 font-medium">{he.audit.date}</th>
                <th className="py-2 font-medium">{he.audit.time}</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((order) => {
                const stamp = formatWarehouseStamp(order.createdAt);
                const status =
                  LABELS[order.status as keyof typeof LABELS] ?? order.status;
                return (
                  <tr key={order.id} className="border-t border-zinc-200">
                    <td className="py-2">{order.externalId}</td>
                    <td className="py-2">{channelLabel(order.channelName)}</td>
                    <td className="py-2">{status}</td>
                    <td className="py-2 tabular-nums">{stamp.date}</td>
                    <td className="py-2 tabular-nums">{stamp.time}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

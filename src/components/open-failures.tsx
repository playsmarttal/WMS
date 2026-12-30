"use client";

import Link from "next/link";
import { useState } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { Button, Ltr } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { canRetry, failureCause, failureSource, groupFailures, type FailureRow } from "@/lib/failure-text";
import { humanError } from "@/lib/human-error";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

const SHOWN = 3;

/** Short version for the operations board: what broke, how often, and where to fix it. */
export function FailureSummary({ rows }: { rows: FailureRow[] }) {
  const groups = groupFailures(rows);
  if (groups.length === 0) return null;
  return (
    <div className="banner banner-danger mt-3" role="status">
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-bold">{he.mvp.openFailures}</p>
        <ul className="space-y-2">
          {groups.slice(0, SHOWN).map((group) => (
            <li key={group.key} className="text-sm">
              <span className="font-bold">
                {group.source}
                {group.count > 1 ? ` · ${group.count}` : ""}
              </span>
              <br />
              {group.cause}
            </li>
          ))}
        </ul>
        {groups.length > SHOWN && <p className="text-sm">+{groups.length - SHOWN}</p>}
        <Link href="/notices" className="inline-block text-sm font-bold underline">
          {he.ops.openNotices}
        </Link>
      </div>
    </div>
  );
}

async function post(action: string, id: string) {
  const res = await fetch("/api/mvp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, id }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? he.common.error);
}

/** Full list on the notices screen, with an action on each row. */
export function OpenFailures({ rows, onChanged }: { rows: FailureRow[]; onChanged: () => Promise<void> }) {
  const { toast } = useFeedback();
  const [busyId, setBusyId] = useState<string | null>(null);
  const open = rows.filter((row) => row.status === "open");
  if (open.length === 0) return null;

  async function run(action: "replayDeadLetter" | "dismissDeadLetter", id: string) {
    setBusyId(id);
    try {
      await post(action, id);
      toast(action === "replayDeadLetter" ? he.mvp.failureResent : he.mvp.failureDismissed, "success");
      await onChanged();
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <CollapsibleCard
      id="open-failures"
      title={he.mvp.openFailures}
      count={open.length}
      hint={he.mvp.openFailuresHint}
      defaultOpen={open.length <= SHOWN}
    >
      <ul className="mt-3 space-y-3">
        {open.map((row) => {
          const stamp = row.createdAt ? formatWarehouseStamp(row.createdAt) : null;
          return (
            <li key={row.id} className="border-t border-[var(--border)] pt-3">
              <p className="font-bold">
                {failureSource(row.kind)}
                {stamp && (
                  <span className="page-sub">
                    {" · "}
                    <Ltr>
                      {stamp.date} {stamp.time}
                    </Ltr>
                  </span>
                )}
              </p>
              <p>{failureCause(row.error)}</p>
              <details className="mt-1 text-sm">
                <summary className="cursor-pointer text-[var(--text-muted)]">{he.mvp.failureDetails}</summary>
                <p dir="ltr" className="mt-1 [overflow-wrap:anywhere]">
                  {row.error}
                </p>
              </details>
              <div className="mt-2 flex flex-wrap gap-2">
                {canRetry(row.kind) && (
                  <Button disabled={busyId !== null} onClick={() => void run("replayDeadLetter", row.id)}>
                    {he.mvp.failureRetry}
                  </Button>
                )}
                <Button
                  tone="secondary"
                  disabled={busyId !== null}
                  onClick={() => void run("dismissDeadLetter", row.id)}
                >
                  {he.mvp.failureDismiss}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </CollapsibleCard>
  );
}

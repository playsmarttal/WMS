"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { ColumnChart } from "@/components/column-chart";
import { LoadError } from "@/components/load-error";
import { Pagination, usePage, usePagedRows, usePageSize } from "@/components/pagination";
import { PeriodPicker } from "@/components/period-picker";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Card, Ltr, Page, PageHeader } from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import { roleLabel } from "@/domain/access";
import type { ActivityDetail, ActivitySummary } from "@/domain/user-activity";
import { he } from "@/i18n/he";
import { lastDays, type Period } from "@/lib/period";
import { useLoaded } from "@/lib/use-loaded";
import { formatWarehouseStamp, warehouseDay } from "@/lib/warehouse-time";

const text = he.activity;
const actionLabels: Record<string, string> = he.audit.actions;
const entityLabels: Record<string, string> = he.audit.entities;

export default function ActivityPage() {
  return (
    <ScreenGate screen="users">
      <Suspense fallback={<WaitingNotice />}>
        <Activity />
      </Suspense>
    </ScreenGate>
  );
}

function Activity() {
  const userId = useSearchParams().get("user");
  const [today] = useState(() => warehouseDay());
  const [period, setPeriod] = useState(() => lastDays(today, 28));
  const picker = <PeriodPicker period={period} today={today} onChange={setPeriod} />;
  return (
    <Page>
      {userId ? (
        <OneUser key={userId} userId={userId} period={period} picker={picker} />
      ) : (
        <AllUsers period={period} picker={picker} />
      )}
    </Page>
  );
}

/** Older rows use names such as "pick.start" for the same action, so rows are joined by their label. */
function countByLabel(rows: ActivityDetail["byAction"]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = actionLabels[row.action] ?? row.action;
    counts.set(label, (counts.get(label) ?? 0) + row.count);
  }
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

function Stamp({ at }: { at: string | null }) {
  if (!at) return <>{text.never}</>;
  const { date, time } = formatWarehouseStamp(at);
  return <Ltr>{`${date} ${time}`}</Ltr>;
}

function Failed({ count }: { count: number }) {
  return count > 0 ? <Badge tone="danger">{count}</Badge> : <>0</>;
}

function AllUsers({ period, picker }: { period: Period; picker: ReactNode }) {
  const { data, error, loading, reload } = useLoaded<ActivitySummary>(
    `/api/users/activity?from=${period.from}&to=${period.to}`,
  );
  const { pageRows, pager } = usePagedRows(data?.users ?? []);
  return (
    <>
      <PageHeader
        title={text.title}
        subtitle={text.subtitle}
        action={
          <Link href="/users" className="btn btn-secondary">
            {text.backToUsers}
          </Link>
        }
      />
      {picker}
      {error && <LoadError message={error} onRetry={reload} />}
      {loading && !data && <WaitingNotice />}
      {data && (
        <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          <div className="table-wrap">
            <table className="data-table" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th style={{ width: "24%" }}>{text.user}</th>
                  <th style={{ width: "14%" }}>{text.lastLogin}</th>
                  <th style={{ width: "14%" }}>{text.lastActivity}</th>
                  <th>{text.activeDays}</th>
                  <th>{text.logins}</th>
                  <th>{text.failedLogins}</th>
                  <th>{text.actions}</th>
                  <th>{text.scans}</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link href={`/users/activity?user=${row.id}`} className="order-id underline">
                        {row.name}
                      </Link>
                      <div className="page-sub">
                        {row.active ? [...new Set(row.roles.map(roleLabel))].join(", ") : he.mvp.inactive}
                      </div>
                    </td>
                    <td><Stamp at={row.lastLogin} /></td>
                    <td><Stamp at={row.lastActivity} /></td>
                    <td>{row.activeDays}</td>
                    <td>{row.logins}</td>
                    <td><Failed count={row.failedLogins} /></td>
                    <td>{row.actions}</td>
                    <td>{row.scans}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pager}
          </div>
          <p className="page-sub">{text.loginNote}</p>
          {data.unknownLogins.length > 0 && (
            <Card className="space-y-3">
              <div>
                <h2 className="text-lg font-bold">{text.unknownTitle}</h2>
                <p className="page-sub">{text.unknownHint}</p>
              </div>
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>{he.mvp.email}</th>
                    <th>{text.attempts}</th>
                    <th>{text.lastAttempt}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.unknownLogins.map((row) => (
                    <tr key={row.email ?? ""}>
                      <td className="break-all">{row.email ? <Ltr>{row.email}</Ltr> : text.noEmail}</td>
                      <td>{row.attempts}</td>
                      <td><Stamp at={row.last} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

function OneUser({ userId, period, picker }: { userId: string; period: Period; picker: ReactNode }) {
  const pageSize = usePageSize();
  const [page, setPage] = usePage(`${period.from}|${period.to}`);
  const { data, error, loading, reload } = useLoaded<ActivityDetail>(
    `/api/users/activity?userId=${encodeURIComponent(userId)}&from=${period.from}&to=${period.to}&page=${page}&pageSize=${pageSize}`,
  );
  const user = data?.user;
  const done = countByLabel(data?.byAction ?? []);
  const top = Math.max(1, ...done.map((row) => row.count));
  return (
    <>
      <PageHeader
        title={user?.name ?? text.title}
        subtitle={user && [[...new Set(user.roles.map(roleLabel))].join(", "), user.active ? "" : he.mvp.inactive].filter(Boolean).join(" · ")}
        action={
          <Link href="/users/activity" className="btn btn-secondary">
            {text.allUsers}
          </Link>
        }
      />
      {picker}
      {error && <LoadError message={error} onRetry={reload} />}
      {loading && !data && <WaitingNotice />}
      {data && user && (
        <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          <p>
            {text.lastLogin}: <strong><Stamp at={user.lastLogin} /></strong> · {text.lastActivity}:{" "}
            <strong><Stamp at={user.lastActivity} /></strong>
          </p>
          <div className="kpi-row">
            {(
              [
                [text.activeDays, user.activeDays],
                [text.logins, user.logins],
                [text.actions, user.actions],
                [text.scans, user.scans],
              ] as const
            ).map(([label, value]) => (
              <Card key={label}>
                <div className="text-sm font-medium">{label}</div>
                <div className="stat-number">{value.toLocaleString("en-US")}</div>
              </Card>
            ))}
          </div>
          {data.total === 0 ? (
            <Card>{text.empty}</Card>
          ) : (
            <>
              <div className="grid items-start gap-4 lg:grid-cols-2">
                <Card>
                  <ColumnChart
                    title={data.days[0].from === data.days[0].to ? text.perDay : text.perWeek}
                    valueLabel={text.count}
                    buckets={data.days}
                  />
                </Card>
                <Card className="space-y-4">
                  <h3 className="text-lg font-bold">{text.byAction}</h3>
                  <ul className="rank-list">
                    {done.map((row) => (
                      <li key={row.label} className="rank-row">
                        <span>{row.label}</span>
                        <strong>{row.count}</strong>
                        <span className="rank-track" aria-hidden>
                          <span className="rank-fill" style={{ width: `${(row.count / top) * 100}%` }} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
              <h3 className="text-lg font-bold">{text.log}</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: "18%" }}>{he.audit.date}</th>
                      <th>{he.audit.action}</th>
                      <th>{he.audit.entity}</th>
                      <th style={{ width: "38%" }}>{he.audit.detail}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.events.map((event) => (
                      <tr key={event.id}>
                        <td><Stamp at={event.createdAt} /></td>
                        <td>
                          <Badge tone={event.action.includes("fail") ? "danger" : "neutral"}>
                            {actionLabels[event.action] ?? event.action}
                          </Badge>
                        </td>
                        <td>{event.entityType ? (entityLabels[event.entityType] ?? event.entityType) : "—"}</td>
                        <td>{event.detail || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pagination total={data.total} page={data.page} onPage={setPage} />
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

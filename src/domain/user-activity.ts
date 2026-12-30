import { sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { inPeriod as during, seriesKey, type SeriesRow } from "@/domain/series-data";
import { listUsers } from "@/domain/mvp";
import { buildSeries, type Series } from "@/lib/series";
import type { Sort } from "@/lib/sort";
import { pageWindow, parsePageSize } from "@/lib/pagination";
import { bucketDays, type DayBucket, type Period } from "@/lib/period";

export type UserActivity = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roles: string[];
  /** All time, so a long absence shows. */
  lastLogin: string | null;
  lastActivity: string | null;
  /** In the chosen period. */
  logins: number;
  failedLogins: number;
  actions: number;
  scans: number;
  activeDays: number;
};

export type UnknownLogin = { email: string | null; attempts: number; last: string };
export type ActivitySummary = { users: UserActivity[]; unknownLogins: UnknownLogin[] };

export type ActivityEvent = {
  id: string;
  action: string;
  entityType: string | null;
  detail: string | null;
  createdAt: string;
};
export type ActivityDetail = {
  user: UserActivity;
  days: DayBucket[];
  byAction: Array<{ action: string; count: number }>;
  events: ActivityEvent[];
  total: number;
  page: number;
};

async function rowsOf<T>(query: SQL): Promise<T[]> {
  return (await getDb().execute(query)) as unknown as T[];
}

const iso = (value: string | Date | null) => (value ? new Date(value).toISOString() : null);
const eventDay = (alias: string) =>
  sql`to_char(${sql.raw(alias)}.created_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD')`;

/** A refused sign-in has no user on the row, only the email that was tried. */
const personEvents = sql`
  select a.id, a.action, a.entity_type, a.detail, a.created_at, coalesce(a.user_id, u.id) as user_id
  from audit_events a
  left join users u
    on a.user_id is null and a.action = 'login_failed' and lower(u.email) = lower(trim(a.detail))
`;

const SESSION_ACTIONS = sql`('login', 'logout', 'login_failed')`;

export async function activitySummary(period: Period): Promise<ActivitySummary> {
  const inPeriod = sql`${eventDay("e")} between ${period.from} and ${period.to}`;
  const [people, events, scans, unknown] = await Promise.all([
    listUsers(),
    rowsOf<{
      user_id: string;
      last_login: string | null;
      last_activity: string | null;
      logins: number;
      failed: number;
      actions: number;
      days: string[] | null;
    }>(sql`
      select e.user_id,
        max(e.created_at) filter (where e.action = 'login') as last_login,
        max(e.created_at) filter (where e.action <> 'login_failed') as last_activity,
        (count(*) filter (where e.action = 'login' and ${inPeriod}))::int as logins,
        (count(*) filter (where e.action = 'login_failed' and ${inPeriod}))::int as failed,
        (count(*) filter (where e.action not in ${SESSION_ACTIONS} and ${inPeriod}))::int as actions,
        array_agg(distinct ${eventDay("e")}) filter (where e.action <> 'login_failed' and ${inPeriod}) as days
      from (${personEvents}) e
      where e.user_id is not null
      group by 1
    `),
    rowsOf<{ user_id: string; last: string; scans: number; days: string[] | null }>(sql`
      select e.user_id, max(e.created_at) as last,
        (count(*) filter (where ${inPeriod}))::int as scans,
        array_agg(distinct ${eventDay("e")}) filter (where ${inPeriod}) as days
      from scan_events e
      where e.user_id is not null
      group by 1
    `),
    rowsOf<{ email: string | null; attempts: number; last: string }>(sql`
      select nullif(lower(trim(e.detail)), '') as email, count(*)::int as attempts, max(e.created_at) as last
      from (${personEvents}) e
      where e.user_id is null and e.action = 'login_failed' and ${inPeriod}
      group by 1
      order by max(e.created_at) desc
      limit 100
    `),
  ]);
  const eventsOf = new Map(events.map((row) => [row.user_id, row]));
  const scansOf = new Map(scans.map((row) => [row.user_id, row]));
  const users = people.map((person): UserActivity => {
    const event = eventsOf.get(person.id);
    const scan = scansOf.get(person.id);
    const seen = [iso(event?.last_activity ?? null), iso(scan?.last ?? null)].filter((at) => at !== null).sort();
    return {
      id: person.id,
      name: person.name,
      email: person.email,
      active: person.active,
      roles: person.roles,
      lastLogin: iso(event?.last_login ?? null),
      lastActivity: seen.at(-1) ?? null,
      logins: event?.logins ?? 0,
      failedLogins: event?.failed ?? 0,
      actions: event?.actions ?? 0,
      scans: scan?.scans ?? 0,
      activeDays: new Set([...(event?.days ?? []), ...(scan?.days ?? [])]).size,
    };
  });
  users.sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "") || a.name.localeCompare(b.name, "he"));
  return {
    users,
    unknownLogins: unknown.map((row) => ({ ...row, last: iso(row.last)! })),
  };
}

/** One person's logged actions, for opening a day of the chart into its hours. */
export async function activitySeries(userId: string, period: Period): Promise<Series> {
  const at = sql`e.created_at`;
  const rows = await rowsOf<SeriesRow>(sql`
    select ${seriesKey(at, period)} as key, count(*)::int as count
    from (${personEvents}) e
    where e.user_id = ${userId} and ${during(at, period)}
    group by 1
  `);
  return buildSeries(period, ["count"], rows);
}

export const EVENT_SORTS = ["date", "action", "entity", "detail"] as const;
const EVENT_ORDER: Record<string, ReturnType<typeof sql>> = {
  date: sql`e.created_at`,
  action: sql`e.action`,
  entity: sql`e.entity_type`,
  detail: sql`nullif(e.detail, '')`,
};

/** One person: what they did, on which days, and every logged event. */
export async function activityDetail(
  userId: string,
  period: Period,
  paging: { page: number; pageSize: number; sort?: Sort },
): Promise<ActivityDetail | null> {
  const user = (await activitySummary(period)).users.find((person) => person.id === userId);
  if (!user) return null;
  const mine = sql`e.user_id = ${userId} and ${eventDay("e")} between ${period.from} and ${period.to}`;
  const [byAction, byDay] = await Promise.all([
    rowsOf<{ action: string; count: number }>(sql`
      select e.action, count(*)::int as count from (${personEvents}) e
      where ${mine} group by 1 order by 2 desc, 1
    `),
    rowsOf<{ day: string; count: number }>(sql`
      select ${eventDay("e")} as day, count(*)::int as count from (${personEvents}) e
      where ${mine} group by 1
    `),
  ]);
  const total = byAction.reduce((sum, row) => sum + row.count, 0);
  const size = parsePageSize(String(paging.pageSize));
  const view = pageWindow(total, paging.page, size);
  const sort = paging.sort ?? { column: "date", direction: "desc" };
  const events = await rowsOf<{
    id: string;
    action: string;
    entity_type: string | null;
    detail: string | null;
    created_at: string;
  }>(sql`
    select e.id, e.action, e.entity_type, e.detail, e.created_at from (${personEvents}) e
    where ${mine}
    order by ${EVENT_ORDER[sort.column]} ${sort.direction === "asc" ? sql`asc` : sql`desc`} nulls last, e.created_at desc, e.id desc
    limit ${size} offset ${view.start}
  `);
  return {
    user,
    days: bucketDays(period, new Map(byDay.map((row) => [row.day, row.count]))),
    byAction,
    events: events.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      detail: row.detail,
      createdAt: iso(row.created_at)!,
    })),
    total,
    page: view.page,
  };
}

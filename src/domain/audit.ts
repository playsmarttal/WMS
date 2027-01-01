import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { auditEvents, users } from "@/db/schema";
import { auditUserOptions } from "@/domain/audit-filters";
import { listActiveUsers } from "@/domain/session";
import type { Sort } from "@/lib/sort";
import { pageWindow, parsePageSize } from "@/lib/pagination";

export async function recordAudit(input: {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  detail?: string;
}) {
  const db = getDb();
  await db.insert(auditEvents).values({
    userId: input.userId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    detail: input.detail,
  });
}

export type AuditFilters = {
  action?: string;
  entityType?: string;
  userId?: string;
  q?: string;
  page?: number;
  pageSize?: number;
  sort?: Sort;
};

export const AUDIT_SORTS = ["date", "time", "user", "action", "entity", "detail"] as const;
const AUDIT_ORDER: Record<string, SQL | PgColumn> = {
  date: auditEvents.createdAt,
  time: sql`(${auditEvents.createdAt} at time zone 'Asia/Jerusalem')::time`,
  user: users.name,
  action: auditEvents.action,
  entity: auditEvents.entityType,
  detail: sql`nullif(${auditEvents.detail}, '')`,
};

/** One page of the action log, with the number of rows on all pages. */
export async function listAudit(filters: AuditFilters = {}) {
  const db = getDb();
  const conditions = [];
  if (filters.action) conditions.push(eq(auditEvents.action, filters.action));
  if (filters.entityType) {
    conditions.push(eq(auditEvents.entityType, filters.entityType));
  }
  if (filters.userId) conditions.push(eq(auditEvents.userId, filters.userId));
  const q = filters.q?.trim();
  if (q) {
    const term = `%${q.slice(0, 80)}%`;
    conditions.push(
      or(
        ilike(auditEvents.detail, term),
        ilike(auditEvents.action, term),
        ilike(users.name, term),
      ),
    );
  }

  const where = conditions.length ? and(...conditions) : undefined;
  const [{ total }] = await db
    .select({ total: count() })
    .from(auditEvents)
    .leftJoin(users, eq(auditEvents.userId, users.id))
    .where(where);
  const size = parsePageSize(String(filters.pageSize ?? ""));
  const view = pageWindow(total, filters.page ?? 1, size);

  const sort = filters.sort ?? { column: "date", direction: "desc" };
  const rows = await db
    .select({
      id: auditEvents.id,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      detail: auditEvents.detail,
      createdAt: auditEvents.createdAt,
      userId: users.id,
      userName: users.name,
      userEmail: users.email,
    })
    .from(auditEvents)
    .leftJoin(users, eq(auditEvents.userId, users.id))
    .where(where)
    .orderBy(
      sql`${AUDIT_ORDER[sort.column]} ${sort.direction === "asc" ? sql`asc` : sql`desc`} nulls last`,
      desc(auditEvents.createdAt),
      desc(auditEvents.id),
    )
    .limit(size)
    .offset(view.start);

  const undoneRows = await db
    .select({ entityId: auditEvents.entityId })
    .from(auditEvents)
    .where(eq(auditEvents.action, "audit_undo"));
  const undoneIds = new Set(
    undoneRows.map((row) => row.entityId).filter((id): id is string => Boolean(id)),
  );
  return {
    events: rows.map((row) => ({ ...row, undone: undoneIds.has(row.id) })),
    total,
    page: view.page,
  };
}

export async function auditFilterOptions() {
  const db = getDb();
  const actions = await db
    .selectDistinct({ action: auditEvents.action })
    .from(auditEvents)
    .orderBy(asc(auditEvents.action));
  const entities = await db
    .selectDistinct({ entityType: auditEvents.entityType })
    .from(auditEvents)
    .orderBy(asc(auditEvents.entityType));
  const directory = await listActiveUsers();
  return {
    actions: actions.map((row) => row.action),
    entities: entities
      .map((row) => row.entityType)
      .filter((value): value is string => Boolean(value)),
    people: auditUserOptions(directory),
  };
}

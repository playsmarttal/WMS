import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { auditEvents, users } from "@/db/schema";
import {
  auditUserOptions,
  timeMatchNeedle,
  type CustomAuditFilter,
} from "@/domain/audit-filters";
import { listActiveUsers } from "@/domain/session";

export type { CustomAuditFilter } from "@/domain/audit-filters";
export { parseCustomAuditParam } from "@/domain/audit-filters";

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
  custom?: CustomAuditFilter[];
  limit?: number;
};

export async function listAudit(filters: AuditFilters = {}) {
  const db = getDb();
  const conditions = [];
  if (filters.action) conditions.push(eq(auditEvents.action, filters.action));
  if (filters.entityType) {
    conditions.push(eq(auditEvents.entityType, filters.entityType));
  }
  if (filters.userId) conditions.push(eq(auditEvents.userId, filters.userId));
  for (const custom of filters.custom ?? []) {
    const term = `%${custom.value}%`;
    if (custom.field === "detail") {
      conditions.push(ilike(auditEvents.detail, term));
    } else if (custom.field === "entityId") {
      conditions.push(ilike(auditEvents.entityId, term));
    } else {
      conditions.push(
        sql`${auditEvents.createdAt}::text ILIKE ${`%${timeMatchNeedle(custom.value)}%`}`,
      );
    }
  }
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

  return db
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
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditEvents.createdAt))
    .limit(Math.min(filters.limit ?? 200, 500));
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

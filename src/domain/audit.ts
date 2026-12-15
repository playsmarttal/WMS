import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { auditEvents, users } from "@/db/schema";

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

export async function listRecentAudit(limit = 50) {
  const db = getDb();
  return db
    .select({
      id: auditEvents.id,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      detail: auditEvents.detail,
      createdAt: auditEvents.createdAt,
      userName: users.name,
      userEmail: users.email,
    })
    .from(auditEvents)
    .leftJoin(users, eq(auditEvents.userId, users.id))
    .orderBy(desc(auditEvents.createdAt))
    .limit(limit);
}

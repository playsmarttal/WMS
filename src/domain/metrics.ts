import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { scanEvents } from "@/db/schema";
import { percentile } from "@/domain/claim";

export async function recordScanEvent(input: {
  kind: "pick" | "pack";
  clientScanId: string;
  durationMs: number;
  userId?: string;
  entityId?: string;
}) {
  const db = getDb();
  const [existing] = await db
    .select({ id: scanEvents.id })
    .from(scanEvents)
    .where(eq(scanEvents.clientScanId, input.clientScanId))
    .limit(1);
  if (existing) return;
  await db.insert(scanEvents).values({
    kind: input.kind,
    clientScanId: input.clientScanId,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    userId: input.userId,
    entityId: input.entityId,
  });
}

/** POC9: server handling time for successful scans. */
export async function scanTimingSummary() {
  const db = getDb();
  const rows = await db
    .select({ durationMs: scanEvents.durationMs })
    .from(scanEvents);
  const sorted = rows.map((row) => row.durationMs).sort((a, b) => a - b);
  return {
    count: sorted.length,
    medianMs: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
  };
}

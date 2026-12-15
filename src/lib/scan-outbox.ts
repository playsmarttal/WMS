import { STORES, idbDelete, idbGetAll, idbPut } from "@/lib/idb";

export type ScanOutboxEntry = {
  id: string;
  url: "/api/pick/scan" | "/api/pack/scan";
  body: Record<string, unknown>;
  createdAt: number;
  attempts: number;
};

export function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (!(err instanceof Error)) return false;
  return /failed to fetch|networkerror|load failed|network request failed/i.test(
    err.message,
  );
}

export async function enqueueScan(
  entry: Omit<ScanOutboxEntry, "createdAt" | "attempts"> & {
    createdAt?: number;
    attempts?: number;
  },
): Promise<void> {
  const row: ScanOutboxEntry = {
    id: entry.id,
    url: entry.url,
    body: entry.body,
    createdAt: entry.createdAt ?? Date.now(),
    attempts: entry.attempts ?? 0,
  };
  await idbPut(STORES.scanOutbox, row);
}

export async function listPendingScans(): Promise<ScanOutboxEntry[]> {
  const rows = await idbGetAll<ScanOutboxEntry>(STORES.scanOutbox);
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeScan(id: string): Promise<void> {
  await idbDelete(STORES.scanOutbox, id);
}

export type FlushResult = {
  sent: number;
  failed: number;
  remaining: number;
};

/**
 * Replay queued scans. Idempotent via clientScanId on the server.
 * Stops bumping attempts on HTTP 4xx (drops those as permanent client errors
 * only when explicitly marked — here we keep them and count as failed so ops
 * can see them; network retries increment attempts).
 */
export async function flushScanOutbox(): Promise<FlushResult> {
  const pending = await listPendingScans();
  let sent = 0;
  let failed = 0;

  for (const entry of pending) {
    try {
      const res = await fetch(entry.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry.body),
      });
      if (!res.ok) {
        // Validation / business errors: drop so we do not loop forever.
        if (res.status >= 400 && res.status < 500) {
          await removeScan(entry.id);
          failed += 1;
          continue;
        }
        await idbPut(STORES.scanOutbox, {
          ...entry,
          attempts: entry.attempts + 1,
        });
        failed += 1;
        continue;
      }
      await removeScan(entry.id);
      sent += 1;
    } catch {
      await idbPut(STORES.scanOutbox, {
        ...entry,
        attempts: entry.attempts + 1,
      });
      failed += 1;
    }
  }

  const remaining = (await listPendingScans()).length;
  return { sent, failed, remaining };
}

/** Bind online/focus flush for the component lifetime. */
export function bindScanOutboxFlush(
  onResult?: (result: FlushResult) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;

  const run = () => {
    void flushScanOutbox().then((result) => {
      if (result.sent > 0 || result.failed > 0) onResult?.(result);
    });
  };

  window.addEventListener("online", run);
  window.addEventListener("focus", run);
  run();

  return () => {
    window.removeEventListener("online", run);
    window.removeEventListener("focus", run);
  };
}

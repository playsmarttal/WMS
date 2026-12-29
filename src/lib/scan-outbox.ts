import { STORES, idbDelete, idbGetAll, idbPut } from "@/lib/idb";

export type ScanOutboxEntry = {
  id: string;
  url: "/api/pick/scan" | "/api/pack/scan";
  body: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  /** Who scanned it. A saved scan is never sent under another worker's name. */
  userId?: string;
  /** Why the server refused it. Kept until the worker retries or removes it. */
  refused?: string;
};

/** Fired on window whenever the saved scans change. */
export const SCAN_OUTBOX_EVENT = "playsmart:scan-outbox";

/** Fired on window after saved scans reach the server, so an open task can reload. */
export const SCANS_SENT_EVENT = "playsmart:scans-sent";

function announceChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SCAN_OUTBOX_EVENT));
}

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
    userId: entry.userId,
  };
  await idbPut(STORES.scanOutbox, row);
  announceChange();
}

export async function listPendingScans(): Promise<ScanOutboxEntry[]> {
  const rows = await idbGetAll<ScanOutboxEntry>(STORES.scanOutbox);
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeScan(id: string): Promise<void> {
  await idbDelete(STORES.scanOutbox, id);
}

/** The worker chose to drop a refused scan. */
export async function discardScan(id: string): Promise<void> {
  await removeScan(id);
  announceChange();
}

/** Scans saved before owners were recorded have no userId and belong to whoever is signed in. */
export function belongsTo(entry: ScanOutboxEntry, userId: string): boolean {
  return !entry.userId || entry.userId === userId;
}

export async function retryRefusedScans(userId: string): Promise<void> {
  for (const entry of await listPendingScans()) {
    if (entry.refused === undefined || !belongsTo(entry, userId)) continue;
    await idbPut(STORES.scanOutbox, { ...entry, refused: undefined });
  }
  announceChange();
}

export type FlushBlock = "signed_out" | "forbidden" | "offline" | "server";

export type FlushResult = {
  sent: number;
  refused: number;
  /** This worker's scans still waiting to be sent. Refused scans are not counted. */
  remaining: number;
  /** Why the queue stopped early, if it did. */
  blocked: FlushBlock | null;
};

/** Replies that say nothing about the scan itself, so it must be kept and sent again. */
function blockFor(status: number): FlushBlock | null {
  if (status === 401) return "signed_out";
  if (status === 403) return "forbidden";
  if (status === 408 || status === 425 || status === 429 || status >= 500) return "server";
  return null;
}

async function sendPending(userId: string | null): Promise<FlushResult> {
  const waiting = async () =>
    (await listPendingScans()).filter(
      (entry) => entry.refused === undefined && (!userId || belongsTo(entry, userId)),
    );
  const pending = await waiting();
  if (!userId) {
    return {
      sent: 0,
      refused: 0,
      remaining: pending.length,
      blocked: pending.length > 0 ? "signed_out" : null,
    };
  }

  let sent = 0;
  let refused = 0;
  let blocked: FlushBlock | null = null;

  for (const entry of pending) {
    let res: Response | null = null;
    try {
      res = await fetch(entry.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry.body),
      });
    } catch {
      blocked = "offline";
    }
    if (res?.ok) {
      await removeScan(entry.id);
      sent += 1;
      continue;
    }
    if (res) blocked = blockFor(res.status);
    if (blocked) {
      // Stop here: a shelf scan has to reach the server before its item scans.
      await idbPut(STORES.scanOutbox, { ...entry, attempts: entry.attempts + 1 });
      break;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    await idbPut(STORES.scanOutbox, {
      ...entry,
      attempts: entry.attempts + 1,
      refused: data?.error ?? "",
    });
    refused += 1;
  }

  const remaining = (await waiting()).length;
  if (pending.length > 0) announceChange();
  if (sent > 0 && typeof window !== "undefined") window.dispatchEvent(new Event(SCANS_SENT_EVENT));
  return { sent, refused, remaining, blocked };
}

let running: Promise<FlushResult> | null = null;

/**
 * Send this worker's saved scans, oldest first. A scan leaves the device only
 * when the server accepts it or the worker removes it. Replays are safe,
 * because the server recognises clientScanId.
 */
export function flushScanOutbox(userId: string | null): Promise<FlushResult> {
  running ??= sendPending(userId).finally(() => {
    running = null;
  });
  return running;
}

/** Send saved scans now, when the network returns and when the window regains focus. */
export function bindScanOutboxFlush(
  userId: string | null,
  onResult?: (result: FlushResult) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;

  let stopped = false;
  const run = () => {
    flushScanOutbox(userId)
      .then((result) => {
        if (!stopped) onResult?.(result);
      })
      .catch(() => undefined);
  };

  window.addEventListener("online", run);
  window.addEventListener("focus", run);
  run();

  return () => {
    stopped = true;
    window.removeEventListener("online", run);
    window.removeEventListener("focus", run);
  };
}

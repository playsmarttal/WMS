"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/session-context";
import { Banner, Button } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import {
  SCAN_OUTBOX_EVENT,
  belongsTo,
  bindScanOutboxFlush,
  discardScan,
  flushScanOutbox,
  listPendingScans,
  retryRefusedScans,
  type FlushBlock,
  type FlushResult,
  type ScanOutboxEntry,
} from "@/lib/scan-outbox";

const count = (text: string, n: number) => text.replace("{count}", String(n));

/** Sends saved scans, and shows the worker any that have not reached the server. */
export function ScanOutboxNotice() {
  const { user, ready } = useSession();
  const { toast } = useFeedback();
  const [scans, setScans] = useState<ScanOutboxEntry[]>([]);
  const [blocked, setBlocked] = useState<FlushBlock | null>(null);
  const [busy, setBusy] = useState(false);
  const userId = user?.id ?? null;

  const onResult = useCallback(
    (result: FlushResult) => {
      setBlocked(result.blocked);
      if (result.sent === 0) return;
      toast(
        result.remaining > 0
          ? he.common.syncedRemaining
              .replace("{sent}", String(result.sent))
              .replace("{remaining}", String(result.remaining))
          : he.common.synced.replace("{sent}", String(result.sent)),
        "success",
      );
    },
    [toast],
  );

  useEffect(() => {
    let stop = false;
    const refresh = () => {
      listPendingScans()
        .then((rows) => {
          if (!stop) setScans(rows);
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener(SCAN_OUTBOX_EVENT, refresh);
    return () => {
      stop = true;
      window.removeEventListener(SCAN_OUTBOX_EVENT, refresh);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    return bindScanOutboxFlush(userId, onResult);
  }, [ready, userId, onResult]);

  if (!ready || scans.length === 0) return null;

  const mine = userId ? scans.filter((scan) => belongsTo(scan, userId)) : scans;
  const waiting = mine.filter((scan) => scan.refused === undefined);
  const refused = userId ? mine.filter((scan) => scan.refused !== undefined) : [];
  const others = scans.length - mine.length;
  const signedOut = !userId || blocked === "signed_out";

  async function send(retry: boolean) {
    if (!userId) return;
    setBusy(true);
    try {
      if (retry) await retryRefusedScans(userId);
      onResult(await flushScanOutbox(userId));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 p-3" role="status" aria-live="polite">
      {waiting.length > 0 && (
        <Banner tone="warning" title={count(he.scanOutbox.waiting, waiting.length)}>
          <p>
            {signedOut
              ? he.scanOutbox.signIn
              : blocked === "forbidden"
                ? he.scanOutbox.forbidden
                : he.scanOutbox.willSend}
          </p>
          <div className="mt-2">
            {signedOut ? (
              <a className="btn btn-secondary" href="/login">
                {he.scanOutbox.toLogin}
              </a>
            ) : (
              <Button tone="secondary" disabled={busy} onClick={() => void send(false)}>
                {he.scanOutbox.sendNow}
              </Button>
            )}
          </div>
        </Banner>
      )}
      {refused.length > 0 && (
        <Banner tone="danger" title={count(he.scanOutbox.refused, refused.length)}>
          <p>{he.scanOutbox.refusedHelp}</p>
          <ul className="mt-2 space-y-2">
            {refused.map((scan) => (
              <li key={scan.id} className="flex flex-wrap items-center gap-2">
                <bdi className="font-bold">{String(scan.body.barcode ?? "")}</bdi>
                <span>{humanError(scan.refused || he.common.error)}</span>
                <Button tone="secondary" disabled={busy} onClick={() => void discardScan(scan.id)}>
                  {he.scanOutbox.remove}
                </Button>
              </li>
            ))}
          </ul>
          <Button className="mt-2" disabled={busy} onClick={() => void send(true)}>
            {he.scanOutbox.retry}
          </Button>
        </Banner>
      )}
      {userId && others > 0 && (
        <Banner tone="info">{count(he.scanOutbox.others, others)}</Banner>
      )}
    </div>
  );
}

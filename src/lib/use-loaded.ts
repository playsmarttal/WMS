"use client";

import { useEffect, useState } from "react";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

/** Loads JSON from a URL. While a new URL loads, `data` still holds the last answer. */
export function useLoaded<T>(url: string) {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const request = `${attempt}|${url}`;

  useEffect(() => {
    const stop = new AbortController();
    fetch(url, { signal: stop.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body) throw new Error(body?.error ?? he.common.error);
        if (stop.signal.aborted) return;
        setData(body);
        setError(null);
        setSettled(request);
      })
      .catch((cause: Error) => {
        if (stop.signal.aborted) return;
        setData(null);
        setError(humanError(cause.message || he.common.error));
        setSettled(request);
      });
    return () => stop.abort();
  }, [url, request]);

  const loading = settled !== request;
  return { data, error: loading ? null : error, loading, reload: () => setAttempt((count) => count + 1) };
}

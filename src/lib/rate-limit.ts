/**
 * Sliding-window request limit, kept in memory. It is exact for one running
 * copy of the app. With several copies, each would count on its own.
 */
type Window = { start: number; count: number; previous: number };

export type RateVerdict = { ok: true } | { ok: false; retryAfter: number };

const MAX_KEYS = 10_000;

export function createRateLimiter(options: { limit: number; windowMs: number }) {
  const { limit, windowMs } = options;
  const windows = new Map<string, Window>();

  function sweep(now: number) {
    for (const [key, window] of windows) {
      if (now - window.start >= windowMs * 2) windows.delete(key);
    }
    // Under a flood of new addresses, drop the oldest so memory stays bounded.
    for (const key of windows.keys()) {
      if (windows.size < MAX_KEYS) break;
      windows.delete(key);
    }
  }

  return function check(key: string, now = Date.now()): RateVerdict {
    let window = windows.get(key);
    if (!window) {
      if (windows.size >= MAX_KEYS) sweep(now);
      window = { start: now, count: 0, previous: 0 };
      windows.set(key, window);
    }
    const passed = Math.floor((now - window.start) / windowMs);
    if (passed > 0) {
      window.previous = passed === 1 ? window.count : 0;
      window.count = 0;
      window.start += passed * windowMs;
    }
    // The last window fades out as this one fills, so there is no burst at the boundary.
    const elapsed = now - window.start;
    const used = window.count + window.previous * (1 - elapsed / windowMs);
    if (used + 1 > limit) {
      return { ok: false, retryAfter: Math.max(1, Math.ceil((windowMs - elapsed) / 1000)) };
    }
    window.count += 1;
    return { ok: true };
  };
}

/**
 * Render sits behind Cloudflare, which sets cf-connecting-ip itself. The start
 * of x-forwarded-for can be written by the caller, so only its end is used.
 */
export function clientAddress(headers: { get(name: string): string | null }): string {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
    "unknown"
  );
}

function hostOf(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * True when a browser sends a change from a page on another site. Browsers
 * always add Origin to such requests. Other services and Postman send none and
 * are not affected: they still need a session or a service token.
 */
export function isForeignChange(req: { method: string; headers: { get(name: string): string | null } }): boolean {
  if (SAFE_METHODS.has(req.method)) return false;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = hostOf(origin);
  if (!host) return true;
  const own = [
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host"),
    hostOf(process.env.RENDER_EXTERNAL_URL?.trim()),
    hostOf(process.env.APP_ORIGIN?.trim()),
  ];
  return !own.includes(host);
}

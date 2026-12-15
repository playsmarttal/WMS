/** HTML escape for label / any interpolated HTML (XSS). */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** True when header-based user impersonation is allowed (tests / local only). */
export function allowHeaderAuth(): boolean {
  if (process.env.WMS_ALLOW_HEADER_AUTH === "1") return true;
  if (process.env.NODE_ENV === "test") return true;
  return false;
}

/** Optional shared secret for mutating APIs (Render: set WMS_API_TOKEN). */
export function requireApiToken(req: Request): void {
  const expected = process.env.WMS_API_TOKEN;
  if (!expected) return; // unset = PoC open mode
  const got = req.headers.get("x-wms-api-token");
  if (got !== expected) {
    throw new Error("Invalid or missing API token");
  }
}

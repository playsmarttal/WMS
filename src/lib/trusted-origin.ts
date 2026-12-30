/**
 * The site's own address, for links in emails and for passkeys. It comes from
 * the host's settings: a caller can write any Host header it likes.
 */
export function trustedOrigin(req: Request): string {
  const configured = process.env.APP_ORIGIN?.trim() || process.env.RENDER_EXTERNAL_URL?.trim();
  if (configured) return new URL(configured).origin;
  if (process.env.NODE_ENV === "production") throw new Error("APP_ORIGIN is not set");
  return `http://${req.headers.get("host") ?? "localhost:3000"}`;
}

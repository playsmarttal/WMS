const PUBLISHED_HOST = ".apps.grok.bot";

function publishedOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname.endsWith(PUBLISHED_HOST)) return url.origin;
  } catch {
    return null;
  }
  return null;
}

/** Public origin for OAuth. The published host's request URL is not the address the browser uses. */
export function appOrigin(req: Request, saved?: string | null): string {
  const fromSaved = publishedOrigin(saved ?? null);
  if (fromSaved) return fromSaved;
  const fromOrigin = publishedOrigin(req.headers.get("origin"));
  if (fromOrigin) return fromOrigin;
  const fromReferer = publishedOrigin(req.headers.get("referer"));
  if (fromReferer) return fromReferer;
  if ((process.env.CURSOR_APP_ID?.trim() ?? "") !== "") {
    return "https://playsmart-wms.apps.grok.bot";
  }
  return new URL(req.url).origin;
}

const PUBLISHED_HOST = ".apps.grok.bot";
const INTERNAL_HOSTS = new Set(["0.0.0.0", "127.0.0.1", "localhost", "::1", "[::1]"]);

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

function hostnameOf(host: string): string {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return "";
  }
}

function isInternalHost(host: string): boolean {
  const hostname = hostnameOf(host);
  return hostname === "" || INTERNAL_HOSTS.has(hostname);
}

function originFromHost(host: string, proto: string): string | null {
  if (!host || isInternalHost(host)) return null;
  const scheme = proto === "http" || proto === "https" ? proto : "https";
  try {
    return new URL(`${scheme}://${host}`).origin;
  } catch {
    return null;
  }
}

function headerOrigin(req: Request): string | null {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? "";
  const host = forwardedHost || req.headers.get("host")?.trim() || "";
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "";
  return originFromHost(host, forwardedProto);
}

function configuredOrigin(): string | null {
  const raw = process.env.RENDER_EXTERNAL_URL?.trim() || process.env.APP_ORIGIN?.trim() || "";
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (isInternalHost(url.host)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Public origin for OAuth. The request URL can be the container listen address, not the browser address. */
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
  const fromHeaders = headerOrigin(req);
  if (fromHeaders) return fromHeaders;
  const requestOrigin = new URL(req.url).origin;
  if (!isInternalHost(new URL(req.url).host)) return requestOrigin;
  return configuredOrigin() ?? requestOrigin;
}

export function shopPublicUrl(path = "/shop"): string {
  const base = (
    process.env.NEXT_PUBLIC_SHOP_URL ??
    process.env.SHOP_URL ??
    "http://127.0.0.1:3001"
  ).replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

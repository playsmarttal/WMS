/** The shop is its own site. A base that still ends with the old /shop path also works. */
export function shopPublicUrl(path = "/"): string {
  const base = (
    process.env.NEXT_PUBLIC_SHOP_URL ??
    process.env.SHOP_URL ??
    "http://127.0.0.1:3001"
  )
    .replace(/\/+$/, "")
    .replace(/\/shop$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

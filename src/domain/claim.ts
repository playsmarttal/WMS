/** Same-day first, then earliest (QA5). Pure so POC3 can be tested without a database. */

export type ClaimLine = { productId: string; qty: number };

export type Claim = {
  id: string;
  type: "standard" | "same_day";
  createdAt: number;
  lines: ClaimLine[];
};

export function rankClaims(claims: Claim[]): Claim[] {
  return [...claims].sort((a, b) => {
    const rank = (type: Claim["type"]) => (type === "same_day" ? 0 : 1);
    const byType = rank(a.type) - rank(b.type);
    if (byType !== 0) return byType;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** All-or-nothing. A claim wins only when every line fits in what earlier claims left. */
export function winningClaimIds(
  available: Map<string, number>,
  claims: Claim[],
): Set<string> {
  const left = new Map(available);
  const won = new Set<string>();
  for (const claim of rankClaims(claims)) {
    const fits = claim.lines.every(
      (line) => (left.get(line.productId) ?? 0) >= line.qty,
    );
    if (!fits) continue;
    for (const line of claim.lines) {
      left.set(line.productId, (left.get(line.productId) ?? 0) - line.qty);
    }
    won.add(claim.id);
  }
  return won;
}

/** Nearest-rank percentile. p95 of a 100-length list is the 95th value. */
export function percentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  const rank = Math.ceil((p / 100) * sortedAsc.length);
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, rank - 1));
  return sortedAsc[idx];
}

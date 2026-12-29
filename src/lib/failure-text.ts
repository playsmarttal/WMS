/** Turns a stored send failure into words a person can act on. The raw error stays behind a toggle. */

export type FailureRow = { id: string; kind: string; error: string; status: string; createdAt?: string };

const SOURCES: Record<string, string> = {
  "notify:email": "התראות בדואר",
  "notify:telegram": "התראות בטלגרם",
  "notify:whatsapp": "התראות בוואטסאפ",
  courier: "תוויות משלוח",
  channel: "עדכון ערוצי מכירה",
};

const CAUSES: Array<[RegExp, string]> = [
  [/not verified|דומיין מאומת|invalid.?from/i, "כתובת השולח לא מאומתת אצל ספק הדואר."],
  [/chat not found/i, "הצ׳אט בטלגרם לא נמצא. ייתכן שהנמען לא לחץ על Start."],
  [/blocked by the user/i, "הנמען חסם את הבוט בטלגרם."],
  [/unauthorized|token|\b401\b/i, "פרטי הגישה לשירות שגויים או חסרים."],
  [/timeout|timed out|fetch failed|ECONN|ENOTFOUND|\b50[234]\b/i, "השירות לא הגיב."],
  [/אין נמעני|recipient/i, "לא הוגדרו נמענים."],
  [/השליח לא ענה/, "חברת השליחויות לא הגיבה."],
];

export function failureSource(kind: string): string {
  return SOURCES[kind] ?? SOURCES[kind.split(":")[0]] ?? "שירות חיצוני";
}

export function failureCause(error: string): string {
  return CAUSES.find(([pattern]) => pattern.test(error))?.[1] ?? "תקלה לא מוכרת. הפרטים המלאים במסך ההתראות.";
}

export type FailureGroup = { key: string; source: string; cause: string; count: number };

/** One entry per problem, so ten failures with one cause read as one thing to fix. */
export function groupFailures(rows: FailureRow[]): FailureGroup[] {
  const groups = new Map<string, FailureGroup>();
  for (const row of rows) {
    if (row.status !== "open") continue;
    const source = failureSource(row.kind);
    const cause = failureCause(row.error);
    const key = `${source}|${cause}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { key, source, cause, count: 1 });
  }
  return [...groups.values()].sort((left, right) => right.count - left.count);
}

export const canRetry = (kind: string) => kind.startsWith("notify:");

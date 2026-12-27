/** The CEO and the developer. Ops can read the trail and cannot reverse it. */
const UNDO_EMAILS = new Set([
  "tal@playsmart.local",
  "ben@playsmart.local",
]);

const REVERSIBLE = new Set([
  "order_created",
  "allocate_ok",
  "pick_start",
  "pick_short",
  "pick_complete",
  "pick_complete_short",
  "pick_cancel",
  "pack_start",
  "pack_complete",
  "pack_exception",
  "handover",
  "stock_adjusted",
]);

export function canUndoAudit(email?: string | null) {
  return UNDO_EMAILS.has((email ?? "").trim());
}

export function reversibleAuditAction(action: string) {
  return REVERSIBLE.has(action);
}

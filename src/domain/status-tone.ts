export type StatusTone = "info" | "success" | "warning" | "danger" | "neutral";

const INFO = new Set([
  "new",
  "waiting_for_picking",
  "in_picking",
  "waiting_for_packing",
  "open",
  "in_progress",
  "pending",
]);

const SUCCESS = new Set([
  "labeled",
  "verified",
  "picked",
  "received",
  "completed",
  "approved",
  "closed",
  "restock",
  "active",
  "replayed",
  "in_packing",
  "sent",
  "simulated",
  "recorded",
]);

const WARNING = new Set([
  "awaiting_stock",
  "same_day",
  "on_hold",
  "short_pick",
  "pack_exception",
  "queue",
  "variance",
  "skipped",
]);

const DANGER = new Set([
  "short",
  "mismatch",
  "exception",
  "failed",
  "cancelled",
  "login_failed",
  "damaged",
  "write_off",
]);

export function statusTone(value: string | null | undefined): StatusTone {
  const key = (value ?? "").trim();
  if (!key) return "neutral";
  if (INFO.has(key)) return "info";
  if (SUCCESS.has(key)) return "success";
  if (WARNING.has(key)) return "warning";
  if (DANGER.has(key)) return "danger";
  if (key.includes("fail") || key.includes("short") || key.includes("exception")) {
    return "danger";
  }
  if (key.includes("wait") || key.includes("pick") || key.includes("pack")) {
    return "info";
  }
  return "neutral";
}

const FLOW = [
  "on_hold",
  "awaiting_stock",
  "new",
  "waiting_for_picking",
  "in_picking",
  "waiting_for_packing",
  "in_packing",
  "labeled",
  "handed_to_carrier",
  "handed_over",
  "cancelled",
];

/** Orders sort by how far they are in the warehouse. Other statuses come after them, by name. */
export function statusOrder(status: string): string {
  const step = FLOW.indexOf(status);
  return step === -1 ? `~${status}` : String(step + 10);
}

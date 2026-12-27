import { he } from "@/i18n/he";

const LEDGER_TYPES: Record<string, string> = {
  opening_balance: he.mvp.ledgerOpening,
  receipt: he.mvp.ledgerReceipt,
  putaway: he.mvp.ledgerPutaway,
  move: he.mvp.ledgerMove,
  pick: he.mvp.ledgerPick,
  pack: he.mvp.ledgerPack,
  ship: he.mvp.ledgerShip,
  return: he.mvp.ledgerReturn,
  adjustment: he.mvp.ledgerAdjustment,
};

const REASONS: Record<string, string> = {
  "opening balance": he.mvp.reasonOpening,
  "customer order": he.mvp.reasonCustomerOrder,
  "purchase receipt": he.mvp.reasonPurchaseReceipt,
  "location move": he.mvp.reasonLocationMove,
  relocate: he.mvp.reasonRelocate,
  "customer return": he.mvp.reasonCustomerReturn,
  customer: he.mvp.reasonCustomer,
  supplier: he.mvp.reasonSupplier,
  "count variance": he.mvp.reasonCountVariance,
  "audit undo — adjustment": he.mvp.reasonAuditAdjust,
  "audit undo — restock": he.mvp.reasonAuditRestock,
  "audit undo — restore cancelled pick": he.mvp.reasonAuditPick,
  "pick cancelled — restock": he.mvp.reasonPickCancelled,
};

export function ledgerTypeLabel(type: string) {
  return LEDGER_TYPES[type] ?? type;
}

export function historyReasonLabel(reason: string) {
  const trimmed = reason.trim();
  if (!trimmed) return "";
  if (REASONS[trimmed]) return REASONS[trimmed];
  const damaged = trimmed.match(/^damaged\s+(\d+)$/i);
  if (damaged) return `${he.mvp.reasonDamaged} ${damaged[1]}`;
  return trimmed;
}

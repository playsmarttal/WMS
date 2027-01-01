/** Delivery times and open purchase orders. Pure functions, no database. */
import { addDays } from "@/domain/forecast";

/** Used when a product has no deliveries yet and nobody set a number. */
export const DEFAULT_LEAD_DAYS = 14;
/** The forecast looks 40 weeks ahead, so a longer wait plus the covered period would not fit in it. */
export const MAX_LEAD_DAYS = 150;

export type LeadTime = {
  productId: string;
  sku: string;
  description: string;
  /** Average days from order to first delivery, or null before the first one. */
  averageDays: number | null;
  deliveries: number;
  /** Set by hand. Wins over the average. */
  manualDays: number | null;
};

export type OpenPurchase = {
  id: string;
  productId: string;
  sku: string;
  description: string;
  supplier: string;
  /** Units still to come. */
  quantity: number;
  orderedOn: string;
  /** Set by hand, or worked out from the product's delivery time. */
  expectedOn: string;
  manual: boolean;
};

export function usualLeadDays(row: Pick<LeadTime, "averageDays" | "manualDays"> | undefined): number | null {
  return row?.manualDays ?? row?.averageDays ?? null;
}

export function averageLeadDays(days: number[]): number | null {
  if (days.length === 0) return null;
  const average = days.reduce((sum, value) => sum + value, 0) / days.length;
  return Math.min(MAX_LEAD_DAYS, Math.max(1, Math.round(average)));
}

export function expectedOn(orderedOn: string, manual: string | null, leadDays: number | null) {
  return manual ?? addDays(orderedOn, leadDays ?? DEFAULT_LEAD_DAYS);
}

export type PurchaseAdvice = {
  /** The open order to enlarge: more units are needed, and this one is already on its way. */
  increase: { id: string; quantity: number } | null;
  /** The shelf runs out before the next delivery arrives. */
  gap: { from: string; until: string } | null;
};

/** What the forecast says about the open purchase orders of one product. */
export function purchaseAdvice(
  row: { suggestedQty: number; stockoutDay: string | null },
  open: OpenPurchase[],
  today: string,
): PurchaseAdvice {
  const byDate = [...open].sort((a, b) => a.expectedOn.localeCompare(b.expectedOn));
  // An overdue order says nothing about when goods arrive, so it cannot be relied on.
  const coming = byDate.find((order) => order.expectedOn >= today);
  return {
    increase: row.suggestedQty > 0 && byDate.length > 0 ? { id: (coming ?? byDate[0]).id, quantity: row.suggestedQty } : null,
    gap:
      row.stockoutDay && coming && coming.expectedOn > row.stockoutDay
        ? { from: row.stockoutDay, until: coming.expectedOn }
        : null,
  };
}

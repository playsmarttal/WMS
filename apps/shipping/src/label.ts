const CARRIER_FAILED = "השליח לא ענה. ההזמנה נשארת באריזה, בלי תווית ובלי שינוי מלאי.";

/** Simulated carrier. A failure throws before any label is returned. */
export function issueSimulatedLabel(
  packTaskId: string,
  options: { fail?: boolean; now?: number } = {},
) {
  if (options.fail) {
    throw new Error(CARRIER_FAILED);
  }
  const tracking = `PS-SIM-${(options.now ?? Date.now()).toString(36).toUpperCase()}`;
  return {
    carrierName: "SimulatedCarrier" as const,
    tracking,
    labelUrl: `/api/pack/label/${packTaskId}?tracking=${encodeURIComponent(tracking)}`,
  };
}

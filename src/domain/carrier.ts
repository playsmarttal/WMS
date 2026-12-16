import { he } from "@/i18n/he";

/** Simulated carrier. A failure throws before any label or stock write. */
export function issueSimulatedLabel(
  packTaskId: string,
  options: { fail?: boolean; now?: number } = {},
) {
  if (options.fail) {
    throw new Error(he.pack.carrierFailed);
  }
  const tracking = `PS-SIM-${(options.now ?? Date.now()).toString(36).toUpperCase()}`;
  return {
    carrierName: "SimulatedCarrier" as const,
    tracking,
    labelUrl: `/api/pack/label/${packTaskId}?tracking=${encodeURIComponent(tracking)}`,
  };
}

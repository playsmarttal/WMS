import { he } from "@/i18n/he";

/** Visible stand-in while a database round trip is still open. */
export function WaitingNotice({
  label = he.common.waiting,
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={
        compact
          ? "mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
          : "mt-6 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-4 text-amber-950"
      }
    >
      <span
        className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-amber-200 border-t-amber-800"
        aria-hidden
      />
      <span className="text-right font-medium">{label}</span>
    </div>
  );
}

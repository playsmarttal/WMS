import { he } from "@/i18n/he";

/** Large stand-in while a database round trip is still open. */
export function WaitingNotice({
  label = he.common.waiting,
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mt-4 grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950"
      >
        <Spinner />
        <span className="text-right text-lg font-bold">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mt-6 rounded-3xl border-2 border-amber-400 bg-amber-50 p-5 text-amber-950 shadow-sm"
    >
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4">
        <span className="grid h-[4.5rem] w-[4.5rem] place-items-center rounded-2xl bg-amber-200">
          <Spinner large />
        </span>
        <div className="text-right">
          <div className="text-2xl font-bold">{he.common.waitingTitle}</div>
          <p className="mt-1 text-lg">{label}</p>
        </div>
      </div>
      <div className="mt-5 space-y-3" aria-hidden>
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-white/80 px-3 py-3"
          >
            <div className="h-12 w-12 animate-pulse rounded-xl bg-amber-200" />
            <div
              className="h-5 animate-pulse rounded-lg bg-amber-200"
              style={{ width: `${72 - row * 12}%` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function Spinner({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`block animate-spin rounded-full border-amber-100 border-t-amber-800 ${
        large ? "h-10 w-10 border-4" : "h-8 w-8 border-4"
      }`}
    />
  );
}

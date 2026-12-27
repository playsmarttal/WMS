import { he } from "@/i18n/he";

/** Stand-in while a database round trip is still open. */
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
        className="banner banner-info"
      >
        <Spinner />
        <span className="text-sm font-bold">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="waiting-card"
    >
      <div className="flex items-center gap-4">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--info-soft)] text-[var(--info)]">
          <Spinner large />
        </span>
        <div>
          <div className="text-lg font-bold">{he.common.waitingTitle}</div>
          <p className="page-sub">{label}</p>
        </div>
      </div>
      <div className="waiting-bar mt-4" aria-hidden>
        <span />
      </div>
      <div className="mt-4 space-y-3" aria-hidden>
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-10 animate-pulse rounded-xl bg-[var(--table-header)]" />
        ))}
      </div>
    </div>
  );
}

function Spinner({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`block animate-spin rounded-full border-[var(--info-soft)] border-t-[var(--info)] ${
        large ? "h-8 w-8 border-4" : "h-6 w-6 border-4"
      }`}
    />
  );
}

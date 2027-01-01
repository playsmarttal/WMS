"use client";

import { useState, type ReactNode } from "react";

const key = (id: string) => `wms.section.${id}`;

function savedOpen(id: string): boolean | null {
  try {
    const value = localStorage.getItem(key(id));
    return value === null ? null : value === "1";
  } catch {
    return null;
  }
}

/** A card that folds to its title. The choice is remembered on this device. */
export function CollapsibleCard({
  id,
  title,
  count,
  hint,
  action,
  defaultOpen = true,
  children,
}: {
  id: string;
  title: string;
  /** Shown beside the title, so a folded list still says how much is inside. */
  count?: number;
  hint?: ReactNode;
  action?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  // Rendered only after sign-in, in the browser, so the saved choice can be read at once.
  const [open, setOpen] = useState(() => (typeof window === "undefined" ? null : savedOpen(id)) ?? defaultOpen);
  return (
    <section className="card card-pad">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 flex-1 text-lg font-bold">
          <button
            type="button"
            className="section-toggle"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
              try {
                localStorage.setItem(key(id), open ? "0" : "1");
              } catch {
                /* private mode: the choice lasts until the page is reloaded */
              }
            }}
          >
            <span className="section-arrow" aria-hidden />
            {title}
            {count !== undefined && ` · ${count}`}
          </button>
        </h2>
        {open && action}
      </div>
      {open && (
        <div className="space-y-4">
          {hint && <p className="page-sub">{hint}</p>}
          {children}
        </div>
      )}
    </section>
  );
}

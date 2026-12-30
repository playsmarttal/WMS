"use client";

import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Ltr } from "@/components/ui";
import { he } from "@/i18n/he";
import { NO_PAGE_SIZES, pageSizeOf, readPageSizes, type PageSizes } from "@/lib/page-sizes";
import { PAGE_SIZES, pageNumbers, pageWindow } from "@/lib/pagination";
import { sendJson } from "@/lib/send-json";

const STORE_KEY = "wms.pageSizes";
const listeners = new Set<() => void>();
let sizes: PageSizes | null = null;

function readSizes(): PageSizes {
  if (sizes === null) {
    try {
      sizes = readPageSizes(JSON.parse(localStorage.getItem(STORE_KEY) ?? "null"));
    } catch {
      sizes = NO_PAGE_SIZES;
    }
  }
  return sizes;
}

function show(next: PageSizes) {
  sizes = next;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  } catch {
    /* private mode: the choice lasts until the page is reloaded */
  }
  for (const listener of listeners) listener();
}

/** Shows the choice at once and saves it with the person, so it follows them to other devices. */
export async function savePageSizes(next: PageSizes) {
  show(next);
  await sendJson("/api/account/preferences", next, "PUT");
}

/** Reads the saved choices after sign-in. Until then, and offline, the last ones on this device are used. */
export async function loadPageSizes() {
  const res = await fetch("/api/account/preferences");
  if (res.ok) show(readPageSizes(await res.json()));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePageSizes(): PageSizes {
  return useSyncExternalStore(subscribe, readSizes, () => NO_PAGE_SIZES);
}

/** Rows per page on this screen. Each screen keeps its own number. */
export function usePageSize(): number {
  return pageSizeOf(usePageSizes(), usePathname());
}

/** The chosen page. A change of resetKey, such as a new search, goes back to page 1. */
export function usePage(resetKey: string): [number, (page: number) => void] {
  const size = usePageSize();
  const key = `${size}|${resetKey}`;
  const [state, setState] = useState({ key, page: 1 });
  return [state.key === key ? state.page : 1, (page) => setState({ key, page })];
}

/** Splits rows that are already loaded into pages. */
export function usePagedRows<T>(rows: T[], resetKey = "") {
  const size = usePageSize();
  const [page, setPage] = usePage(resetKey);
  const view = pageWindow(rows.length, page, size);
  return {
    pageRows: rows.slice(view.start, view.end),
    pager: <Pagination total={rows.length} page={view.page} onPage={setPage} />,
  };
}

export function Pagination({
  total,
  page,
  onPage,
}: {
  total: number;
  page: number;
  onPage: (page: number) => void;
}) {
  const path = usePathname();
  const sizes = usePageSizes();
  const size = pageSizeOf(sizes, path);
  if (total <= PAGE_SIZES[0]) return null;
  const view = pageWindow(total, page, size);
  return (
    <div className="pagination">
      <label className="flex items-center gap-2">
        {he.paging.rowsPerPage}
        <select
          className="field pagination-size"
          value={size}
          onChange={(event) => {
            const pageRows = { ...sizes.pageRows, [path]: Number(event.target.value) };
            // Not saved, for example offline: it still applies on this device.
            savePageSizes({ ...sizes, pageRows }).catch(() => undefined);
          }}
        >
          {PAGE_SIZES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <span>
        <Ltr>
          {view.start + 1}–{view.end}
        </Ltr>{" "}
        {he.paging.of} <Ltr>{total}</Ltr>
      </span>
      {view.pages > 1 && (
        <nav aria-label={he.paging.pages} className="flex flex-wrap items-center gap-1">
          <button type="button" className="chip" disabled={view.page === 1} onClick={() => onPage(view.page - 1)}>
            {he.paging.previous}
          </button>
          {pageNumbers(view.page, view.pages).map((item, index) =>
            item === null ? (
              <span key={`gap-${index}`} aria-hidden className="px-1">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`chip ${item === view.page ? "chip-active" : ""}`}
                aria-label={`${he.paging.page} ${item}`}
                aria-current={item === view.page ? "page" : undefined}
                onClick={() => onPage(item)}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            className="chip"
            disabled={view.page === view.pages}
            onClick={() => onPage(view.page + 1)}
          >
            {he.paging.next}
          </button>
        </nav>
      )}
    </div>
  );
}

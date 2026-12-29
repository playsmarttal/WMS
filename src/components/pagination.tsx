"use client";

import { useState, useSyncExternalStore } from "react";
import { Ltr } from "@/components/ui";
import { he } from "@/i18n/he";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, pageNumbers, pageWindow, parsePageSize } from "@/lib/pagination";

const SIZE_KEY = "wms.rowsPerPage";
const listeners = new Set<() => void>();
let chosen: number | null = null;

function readSize(): number {
  if (chosen === null) {
    try {
      chosen = parsePageSize(localStorage.getItem(SIZE_KEY));
    } catch {
      chosen = DEFAULT_PAGE_SIZE;
    }
  }
  return chosen;
}

function writeSize(size: number) {
  chosen = size;
  try {
    localStorage.setItem(SIZE_KEY, String(size));
  } catch {
    /* private mode: the choice lasts until the page is reloaded */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Rows per page, one choice for every table, remembered on this device. */
export function usePageSize(): number {
  return useSyncExternalStore(subscribe, readSize, () => DEFAULT_PAGE_SIZE);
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
  const size = usePageSize();
  if (total <= PAGE_SIZES[0]) return null;
  const view = pageWindow(total, page, size);
  return (
    <div className="pagination">
      <label className="flex items-center gap-2">
        {he.paging.rowsPerPage}
        <select
          className="field pagination-size"
          value={size}
          onChange={(event) => writeSize(Number(event.target.value))}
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

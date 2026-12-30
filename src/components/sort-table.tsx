"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { usePagedRows } from "@/components/pagination";
import { he } from "@/i18n/he";
import { nextSort, sortRows, type Sort, type SortValue } from "@/lib/sort";

/** A column title that sorts. The arrow shows only on the active column. */
export function SortHeader({
  column,
  sort,
  onSort,
  style,
  children,
}: {
  column: string;
  sort: Sort | null;
  onSort: (sort: Sort) => void;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const active = sort?.column === column;
  return (
    <th style={style} aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        className={`sort-button ${active ? "is-active" : ""}`}
        title={he.paging.sort}
        onClick={() => onSort(nextSort(sort, column))}
      >
        {children}
        {active && <span aria-hidden>{sort.direction === "asc" ? "▲" : "▼"}</span>}
      </button>
    </th>
  );
}

/**
 * Sorts loaded rows by one column at a time. `first` is the column the rows
 * already come sorted by, so its arrow shows from the start.
 */
export function useSort<T, K extends string>(rows: T[], values: Record<K, (row: T) => SortValue>, first?: `${NoInfer<K>}:${"asc" | "desc"}`) {
  const [sort, setSort] = useState<Sort | null>(() => {
    if (!first) return null;
    const [column, direction] = first.split(":");
    return { column, direction: direction as Sort["direction"] };
  });
  const [touched, setTouched] = useState(false);
  const valueOf = sort && touched ? values[sort.column as K] : null;
  const direction = sort?.direction ?? "asc";
  return {
    rows: valueOf ? sortRows(rows, valueOf, direction) : rows,
    sortKey: sort ? `${sort.column}:${sort.direction}` : "",
    th: (column: K, label: ReactNode, style?: CSSProperties) => (
      <SortHeader
        key={column}
        column={column}
        sort={sort}
        style={style}
        onSort={(next) => {
          setTouched(true);
          setSort(next);
        }}
      >
        {label}
      </SortHeader>
    ),
  };
}

/** Sorted first, and only then split into pages. */
export function useSortedPages<T, K extends string>(
  rows: T[],
  values: Record<K, (row: T) => SortValue>,
  { first, resetKey = "" }: { first?: `${NoInfer<K>}:${"asc" | "desc"}`; resetKey?: string } = {},
) {
  const sorted = useSort(rows, values, first);
  const { pageRows, pager } = usePagedRows(sorted.rows, `${sorted.sortKey}|${resetKey}`);
  return { pageRows, pager, th: sorted.th };
}

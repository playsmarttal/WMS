import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "@/lib/pagination";

/** Rows per page: one default for the person, and the screens where they chose another number. */
export type PageSizes = { rowsPerPage: number; pageRows: Record<string, number> };

export const NO_PAGE_SIZES: PageSizes = { rowsPerPage: DEFAULT_PAGE_SIZE, pageRows: {} };

const isSize = (value: unknown): value is number => PAGE_SIZES.some((size) => size === value);

export function readPageSizes(value: unknown): PageSizes {
  const raw = (value ?? {}) as { rowsPerPage?: unknown; pageRows?: unknown };
  const pages = raw.pageRows && typeof raw.pageRows === "object" ? Object.entries(raw.pageRows) : [];
  return {
    rowsPerPage: isSize(raw.rowsPerPage) ? raw.rowsPerPage : DEFAULT_PAGE_SIZE,
    pageRows: Object.fromEntries(pages.filter((entry): entry is [string, number] => isSize(entry[1]))),
  };
}

export function pageSizeOf(sizes: PageSizes, path: string): number {
  return sizes.pageRows[path] ?? sizes.rowsPerPage;
}

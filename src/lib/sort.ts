export type SortDirection = "asc" | "desc";
export type Sort = { column: string; direction: SortDirection };
export type SortValue = string | number | boolean | null | undefined;

/** Numbers by size, text by the Hebrew alphabet with numbers inside read as numbers. */
function compare(a: SortValue, b: SortValue): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), "he", { numeric: true, sensitivity: "base" });
}

const empty = (value: SortValue) =>
  value === null || value === undefined || value === "" || (typeof value === "number" && Number.isNaN(value));

/** Empty cells stay last in both directions. Rows that tie keep their order. */
export function sortRows<T>(rows: T[], valueOf: (row: T) => SortValue, direction: SortDirection): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return rows
    .map((row) => ({ row, value: valueOf(row) }))
    .sort((a, b) => {
      if (empty(a.value) || empty(b.value)) return Number(empty(a.value)) - Number(empty(b.value));
      return sign * compare(a.value, b.value);
    })
    .map(({ row }) => row);
}

/** Pressing the active column turns it round. Another column starts from its first value. */
export function nextSort(current: Sort | null, column: string): Sort {
  if (current?.column !== column) return { column, direction: "asc" };
  return { column, direction: current.direction === "asc" ? "desc" : "asc" };
}

/** Reads "column:direction" from a request, and only for a known column. */
export function parseSort(value: string | null, columns: readonly string[], fallback: Sort): Sort {
  const [column, direction] = (value ?? "").split(":");
  if (!columns.includes(column) || (direction !== "asc" && direction !== "desc")) return fallback;
  return { column, direction };
}

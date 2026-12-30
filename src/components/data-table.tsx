"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import type { SortValue } from "@/lib/sort";
import { useSortedPages } from "./sort-table";

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  empty,
  onRowClick,
  resetKey,
}: {
  columns: Array<{
    header: string;
    cell: (row: T) => ReactNode;
    /** What the column sorts by. Without it the column does not sort. */
    sort?: (row: T) => SortValue;
    className?: string;
    width?: string;
  }>;
  rows: T[];
  empty: string;
  onRowClick?: (row: T) => void;
  resetKey?: string;
}) {
  const { pageRows, pager, th } = useSortedPages(
    rows,
    Object.fromEntries(columns.flatMap(({ header, sort }) => (sort ? [[header, sort]] : []))),
    { resetKey },
  );
  return (
    <div className="table-wrap mt-2">
    <div className="max-h-[70vh] overflow-auto">
      <table className="data-table">
        <colgroup>
          {columns.map((column) => (
            <col key={column.header} style={column.width ? { width: column.width } : undefined} />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-10">
          <tr>
            {columns.map((column) =>
              column.sort ? th(column.header, column.header) : <th key={column.header}>{column.header}</th>,
            )}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td className="text-[var(--text-muted)]" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          )}
          {pageRows.map((row) => (
            <tr
              key={row.id}
              className={onRowClick ? "clickable-row" : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <td key={column.header} className={column.className}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {pager}
    </div>
  );
}

export function RowButton({
  icon,
  tone,
  children,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  tone: "orange" | "violet" | "green" | "cyan";
}) {
  const look = tone === "green" ? "btn-primary" : "btn-primary";
  return (
    <button type={type} className={`btn ${look} ${className}`} {...props}>
      <Icon name={icon} size={18} />
      {children}
    </button>
  );
}

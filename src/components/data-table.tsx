import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  empty,
}: {
  columns: Array<{
    header: string;
    cell: (row: T) => ReactNode;
    className?: string;
  }>;
  rows: T[];
  empty: string;
}) {
  return (
    <div className="table-wrap mt-2 max-h-[70vh]">
      <table className="data-table">
        <thead className="sticky top-0 z-10">
          <tr>
            {columns.map((column) => (
              <th key={column.header}>{column.header}</th>
            ))}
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
          {rows.map((row) => (
            <tr key={row.id}>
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

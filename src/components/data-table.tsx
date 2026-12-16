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
    <div className="mt-5 max-h-[70vh] overflow-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <table className="w-full min-w-[760px] border-collapse text-right text-base">
        <thead className="sticky top-0 z-10 bg-zinc-100 text-zinc-700">
          <tr>
            {columns.map((column) => (
              <th key={column.header} className="px-4 py-3 font-semibold">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td className="px-4 py-6 text-lg text-zinc-500" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          )}
          {rows.map((row) => (
            <tr
              key={row.id}
              className="border-t border-zinc-100 odd:bg-white even:bg-zinc-50"
            >
              {columns.map((column) => (
                <td
                  key={column.header}
                  className={`px-4 py-3 align-middle ${column.className ?? ""}`}
                >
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

const rowTone = {
  orange: "bg-orange-600 text-white shadow-[0_4px_0_#9a3412]",
  violet: "bg-violet-700 text-white shadow-[0_4px_0_#4c1d95]",
  green: "bg-emerald-600 text-white shadow-[0_4px_0_#065f46]",
  cyan: "bg-cyan-700 text-white shadow-[0_4px_0_#164e63]",
};

export function RowButton({
  icon,
  tone,
  children,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  tone: keyof typeof rowTone;
}) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-bold active:translate-y-1 active:shadow-none disabled:opacity-55 ${rowTone[tone]} ${className}`}
      {...props}
    >
      <Icon name={icon} size={22} />
      {children}
    </button>
  );
}

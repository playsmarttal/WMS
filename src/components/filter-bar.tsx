"use client";

import { useCallback, useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { he } from "@/i18n/he";

export type ColumnFilter = {
  id: string;
  label: string;
  options?: Array<{ value: string; label: string }>;
  dir?: "ltr" | "rtl";
};

const controlClass = "field";

export function useTableFilters() {
  const [search, setSearch] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const setValue = useCallback((id: string, value: string) => {
    setValues((current) => ({ ...current, [id]: value }));
  }, []);
  return { search, setSearch, values, setValue };
}

export function FilterBar({
  search,
  onSearchChange,
  fields,
  values,
  onValueChange,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  fields: ColumnFilter[];
  values: Record<string, string>;
  onValueChange: (id: string, value: string) => void;
}) {
  const searchId = useId();
  const [shown, setShown] = useState<string[]>([]);
  const remaining = fields.filter((field) => !shown.includes(field.id));

  function add(id: string) {
    if (!id || !fields.some((field) => field.id === id)) return;
    setShown((current) => (current.includes(id) ? current : [...current, id]));
  }

  function remove(id: string) {
    setShown((current) => current.filter((item) => item !== id));
    onValueChange(id, "");
  }

  return (
    <div className="mt-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-56 flex-1 flex-col gap-2">
          <label htmlFor={searchId} className="text-sm font-medium text-[var(--text)]">
            {he.filters.search}
          </label>
          <div className="search-field">
            <Icon name="search" size={16} />
            <input
              id={searchId}
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </div>
        </div>

        {remaining.length > 0 && (
          <div className="flex min-w-44 flex-col gap-2">
            <label
              htmlFor={`${searchId}-add`}
              className="flex items-center gap-2 text-sm font-medium text-[var(--text)]"
            >
              <Icon name="filter" size={16} />
              {he.filters.add}
            </label>
            <select
              id={`${searchId}-add`}
              value=""
              onChange={(event) => add(event.target.value)}
              className={controlClass}
            >
              <option value="">{he.filters.choose}</option>
              {remaining.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {shown.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          {shown.map((id) => {
            const field = fields.find((item) => item.id === id);
            if (!field) return null;
            const value = values[field.id] ?? "";
            return (
              <FilterFrame key={field.id} label={field.label} onRemove={() => remove(field.id)}>
                {field.options ? (
                  <select
                    value={value}
                    onChange={(event) => onValueChange(field.id, event.target.value)}
                    className={controlClass}
                  >
                    <option value="">{he.filters.all}</option>
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={value}
                    dir={field.dir}
                    onChange={(event) => onValueChange(field.id, event.target.value)}
                    className={controlClass}
                  />
                )}
              </FilterFrame>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FilterFrame({
  label,
  onRemove,
  children,
}: {
  label: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-52 flex-col gap-2 text-sm font-medium text-[var(--text)]">
      <span className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1 font-normal text-[var(--text-muted)] underline"
        >
          <Icon name="close" size={14} />
          {he.filters.remove}
        </button>
      </span>
      <label className="contents">
        <span className="sr-only">{label}</span>
        {children}
      </label>
    </div>
  );
}

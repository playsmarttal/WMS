"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ScreenGate } from "@/components/screen-gate";
import { WaitingNotice } from "@/components/waiting-notice";
import {
  CUSTOM_AUDIT_FIELDS,
  type CustomAuditField,
  type CustomAuditFilter,
} from "@/domain/audit-filters";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

type Event = {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  detail: string | null;
  createdAt: string;
  userName: string | null;
};

type Options = {
  actions: string[];
  entities: string[];
  people: Array<{ id: string; name: string }>;
};

type Predefined = "search" | "user" | "action" | "entity";

const actionLabels: Record<string, string> = he.audit.actions;
const entityLabels: Record<string, string> = he.audit.entities;

const predefinedFilters: Array<{ id: Predefined; label: string }> = [
  { id: "search", label: he.audit.search },
  { id: "user", label: he.audit.user },
  { id: "action", label: he.audit.action },
  { id: "entity", label: he.audit.entity },
];

const customFieldLabels: Record<CustomAuditField, string> = {
  detail: he.audit.detail,
  entityId: he.audit.entityId,
  time: he.audit.time,
};

function labelOf(map: Record<string, string>, key: string | null) {
  if (!key) return "—";
  return map[key] ?? key;
}

function actionTone(action: string) {
  if (
    action.includes("fail") ||
    action.includes("short") ||
    action.includes("exception")
  ) {
    return "bg-amber-100 text-amber-950";
  }
  if (action.startsWith("pick")) return "bg-orange-100 text-orange-900";
  if (action.startsWith("pack") || action === "label_reprint") {
    return "bg-violet-100 text-violet-900";
  }
  if (action === "handover" || action.startsWith("handover")) {
    return "bg-emerald-100 text-emerald-900";
  }
  if (
    action.startsWith("allocate") ||
    action.startsWith("order") ||
    action.startsWith("gift")
  ) {
    return "bg-cyan-100 text-cyan-900";
  }
  return "bg-slate-100 text-slate-800";
}

export default function AuditPage() {
  return (
    <ScreenGate screen="audit">
      <AuditTable />
    </ScreenGate>
  );
}

function AuditTable() {
  const [events, setEvents] = useState<Event[]>([]);
  const [options, setOptions] = useState<Options>({
    actions: [],
    entities: [],
    people: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Predefined[]>([]);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [userId, setUserId] = useState("");
  const [customs, setCustoms] = useState<CustomAuditFilter[]>([]);
  const [customQuery, setCustomQuery] = useState<CustomAuditFilter[]>([]);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftField, setDraftField] = useState<CustomAuditField>("detail");
  const [draftValue, setDraftValue] = useState("");

  const remaining = predefinedFilters.filter((item) => !shown.includes(item.id));
  const usedCustom = new Set(customs.map((item) => item.field));
  const remainingCustom = CUSTOM_AUDIT_FIELDS.filter((field) => !usedCustom.has(field));

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(q), 250);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    const timer = window.setTimeout(() => setCustomQuery(customs), 250);
    return () => window.clearTimeout(timer);
  }, [customs]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (shown.includes("search") && query) params.set("q", query);
    if (shown.includes("action") && action) params.set("action", action);
    if (shown.includes("entity") && entity) params.set("entity", entity);
    if (shown.includes("user") && userId) params.set("userId", userId);
    for (const custom of customQuery) {
      const value = custom.value.trim();
      if (value) params.append("custom", `${custom.field}:${value}`);
    }
    const suffix = params.size ? `?${params}` : "";
    let stop = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/audit${suffix}`)
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error ?? "Failed");
          if (stop) return;
          setEvents(d.events);
          setOptions(d.options);
          setError(null);
        })
        .catch((e: Error) => {
          if (!stop) setError(humanError(e.message));
        })
        .finally(() => {
          if (!stop) setLoading(false);
        });
    }, 0);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [shown, query, action, entity, userId, customQuery]);

  function addPredefined(id: Predefined) {
    setShown((current) => (current.includes(id) ? current : [...current, id]));
  }

  function removePredefined(id: Predefined) {
    setShown((current) => current.filter((item) => item !== id));
    if (id === "search") {
      setQ("");
      setQuery("");
    }
    if (id === "action") setAction("");
    if (id === "entity") setEntity("");
    if (id === "user") setUserId("");
  }

  function openCustom() {
    const next = remainingCustom[0];
    if (!next) return;
    setDraftField(next);
    setDraftValue("");
    setCustomOpen((open) => !open);
  }

  function addCustom() {
    const value = draftValue.trim();
    if (!value) return;
    setCustoms((current) => [
      ...current.filter((item) => item.field !== draftField),
      { field: draftField, value },
    ]);
    setDraftValue("");
    setCustomOpen(false);
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.audit.title}</h1>
      <p className="mt-1 text-zinc-600">{he.audit.subtitle}</p>

      <div className="mt-5 flex flex-wrap items-end gap-3">
        {shown.includes("search") && (
          <FilterFrame label={he.audit.search} onRemove={() => removePredefined("search")}>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={controlClass}
            />
          </FilterFrame>
        )}
        {shown.includes("user") && (
          <FilterSelect
            label={he.audit.user}
            value={userId}
            onChange={setUserId}
            onRemove={() => removePredefined("user")}
            options={options.people.map((person) => ({
              value: person.id,
              label: person.name,
            }))}
          />
        )}
        {shown.includes("action") && (
          <FilterSelect
            label={he.audit.action}
            value={action}
            onChange={setAction}
            onRemove={() => removePredefined("action")}
            options={options.actions.map((item) => ({
              value: item,
              label: labelOf(actionLabels, item),
            }))}
          />
        )}
        {shown.includes("entity") && (
          <FilterSelect
            label={he.audit.entity}
            value={entity}
            onChange={setEntity}
            onRemove={() => removePredefined("entity")}
            options={options.entities.map((item) => ({
              value: item,
              label: labelOf(entityLabels, item),
            }))}
          />
        )}
        {customs.map((custom) => (
          <FilterFrame
            key={custom.field}
            label={customFieldLabels[custom.field]}
            onRemove={() =>
              setCustoms((current) => current.filter((item) => item.field !== custom.field))
            }
          >
            <input
              value={custom.value}
              onChange={(e) =>
                setCustoms((current) =>
                  current.map((item) =>
                    item.field === custom.field ? { ...item, value: e.target.value } : item,
                  ),
                )
              }
              className={controlClass}
            />
          </FilterFrame>
        ))}
        {remaining.length > 0 && (
          <label className="block min-w-44 text-sm font-medium text-zinc-700">
            {he.audit.addFilter}
            <select
              value=""
              onChange={(e) => {
                const id = e.target.value as Predefined;
                if (id) addPredefined(id);
              }}
              className={controlClass}
            >
              <option value="">{he.audit.chooseFilter}</option>
              {remaining.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {remainingCustom.length > 0 && (
          <button
            type="button"
            onClick={openCustom}
            className={`${controlClass} px-4 font-semibold`}
          >
            {he.audit.customFilter}
          </button>
        )}
      </div>

      {customOpen && remainingCustom.length > 0 && (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block min-w-44 text-sm font-medium text-zinc-700">
            {he.audit.field}
            <select
              value={draftField}
              onChange={(e) => setDraftField(e.target.value as CustomAuditField)}
              className={controlClass}
            >
              {remainingCustom.map((field) => (
                <option key={field} value={field}>
                  {customFieldLabels[field]}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-52 text-sm font-medium text-zinc-700">
            {he.audit.customValue}
            <input
              value={draftValue}
              onChange={(e) => setDraftValue(e.target.value)}
              className={controlClass}
            />
          </label>
          <button
            type="button"
            onClick={addCustom}
            disabled={!draftValue.trim()}
            className={`${controlClass} px-4 font-semibold disabled:opacity-50`}
          >
            {he.audit.applyCustom}
          </button>
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      {loading && <WaitingNotice />}

      {!loading && events.length === 0 && (
        <p className="mt-6 text-lg text-zinc-500">{he.audit.empty}</p>
      )}

      {events.length > 0 && (
        <div className="mt-5 overflow-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <p className="border-b border-zinc-100 px-4 py-2 text-sm text-zinc-500">
            {he.audit.showing} {events.length}
          </p>
          <table className="w-full min-w-[760px] border-collapse text-right text-base">
            <thead className="sticky top-0 bg-zinc-100 text-zinc-700">
              <tr>
                <th className="px-4 py-3 font-semibold">{he.audit.date}</th>
                <th className="px-4 py-3 font-semibold">{he.audit.time}</th>
                <th className="px-4 py-3 font-semibold">{he.audit.user}</th>
                <th className="px-4 py-3 font-semibold">{he.audit.action}</th>
                <th className="px-4 py-3 font-semibold">{he.audit.entity}</th>
                <th className="px-4 py-3 font-semibold">{he.audit.detail}</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => {
                const stamp = formatWarehouseStamp(event.createdAt);
                return (
                  <tr key={event.id} className="border-t border-zinc-100 odd:bg-white even:bg-zinc-50">
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-700" dir="ltr">
                      {stamp.date}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-700" dir="ltr">
                      {stamp.time}
                    </td>
                    <td className="px-4 py-3 font-medium">{event.userName ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${actionTone(event.action)}`}>
                        {labelOf(actionLabels, event.action)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{labelOf(entityLabels, event.entityType)}</td>
                    <td className="max-w-xs px-4 py-3 break-words text-zinc-700">
                      {event.detail || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

const controlClass =
  "mt-1 min-h-14 w-full rounded-xl border-2 border-zinc-300 bg-white px-3 text-lg";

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
    <div className="block min-w-52 text-sm font-medium text-zinc-700">
      <span className="flex items-center justify-between gap-3">
        {label}
        <button type="button" onClick={onRemove} className="font-normal text-zinc-500 underline">
          {he.audit.remove}
        </button>
      </span>
      {children}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  onRemove,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onRemove: () => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <FilterFrame label={label} onRemove={onRemove}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={controlClass}>
        <option value="">{he.audit.all}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FilterFrame>
  );
}

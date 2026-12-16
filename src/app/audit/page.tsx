"use client";

import { useEffect, useState } from "react";
import { ScreenGate } from "@/components/screen-gate";
import { WaitingNotice } from "@/components/waiting-notice";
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

const actionLabels = he.audit.actions;
const entityLabels = he.audit.entities;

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
  if (action === "handover") return "bg-emerald-100 text-emerald-900";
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
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [userId, setUserId] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(q), 250);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (action) params.set("action", action);
    if (entity) params.set("entity", entity);
    if (userId) params.set("userId", userId);
    const suffix = params.size ? `?${params}` : "";
    let stop = false;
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
    return () => {
      stop = true;
    };
  }, [query, action, entity, userId]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.audit.title}</h1>
      <p className="mt-1 text-zinc-600">{he.audit.subtitle}</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm font-medium text-zinc-700">
          {he.audit.search}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="mt-1 min-h-14 w-full rounded-xl border-2 border-zinc-300 px-3 text-lg"
          />
        </label>
        <FilterSelect
          label={he.audit.user}
          value={userId}
          onChange={setUserId}
          options={options.people.map((person) => ({
            value: person.id,
            label: person.name,
          }))}
        />
        <FilterSelect
          label={he.audit.action}
          value={action}
          onChange={setAction}
          options={options.actions.map((item) => ({
            value: item,
            label: labelOf(actionLabels, item),
          }))}
        />
        <FilterSelect
          label={he.audit.entity}
          value={entity}
          onChange={setEntity}
          options={options.entities.map((item) => ({
            value: item,
            label: labelOf(entityLabels, item),
          }))}
        />
      </div>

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

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block text-sm font-medium text-zinc-700">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 min-h-14 w-full rounded-xl border-2 border-zinc-300 bg-white px-3 text-lg"
      >
        <option value="">{he.audit.all}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

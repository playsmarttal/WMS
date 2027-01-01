"use client";

import { useEffect, useState } from "react";
import { FilterBar, useTableFilters } from "@/components/filter-bar";
import { SortHeader } from "@/components/sort-table";
import { Pagination, usePage, usePageSize } from "@/components/pagination";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Banner, Ltr, Page, PageHeader } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { reversibleAuditAction } from "@/domain/audit-privilege";
import { he } from "@/i18n/he";
import type { Sort } from "@/lib/sort";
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
  undone?: boolean;
};

type Options = {
  actions: string[];
  entities: string[];
  people: Array<{ id: string; name: string }>;
};

const actionLabels: Record<string, string> = he.audit.actions;
const entityLabels: Record<string, string> = he.audit.entities;

function labelOf(map: Record<string, string>, key: string | null) {
  if (!key) return "—";
  return map[key] ?? key;
}

function actionTone(action: string): "info" | "success" | "warning" | "danger" | "neutral" {
  if (
    action.includes("fail") ||
    action.includes("short") ||
    action.includes("exception")
  ) {
    return "danger";
  }
  if (action.startsWith("pick") || action.startsWith("pack") || action === "label_reprint") {
    return "info";
  }
  if (action === "handover" || action.startsWith("handover")) {
    return "success";
  }
  if (
    action.startsWith("allocate") ||
    action.startsWith("order") ||
    action.startsWith("gift")
  ) {
    return "warning";
  }
  return "neutral";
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
  const [total, setTotal] = useState(0);
  const [shownPage, setShownPage] = useState(1);
  const [options, setOptions] = useState<Options>({
    actions: [],
    entities: [],
    people: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { confirm, toast } = useFeedback();
  const { search, setSearch, values, setValue } = useTableFilters();
  const [query, setQuery] = useState("");
  const action = values.action ?? "";
  const entity = values.entity ?? "";
  const userId = values.user ?? "";
  const pageSize = usePageSize();
  const [sort, setSort] = useState<Sort>({ column: "date", direction: "desc" });
  const order = `${sort.column}:${sort.direction}`;
  const [page, setPage] = usePage(JSON.stringify([query, action, entity, userId, order]));

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (action) params.set("action", action);
    if (entity) params.set("entity", entity);
    if (userId) params.set("userId", userId);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    params.set("sort", order);
    let stop = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/audit?${params}`)
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error ?? "Failed");
          if (stop) return;
          setEvents(d.events);
          setTotal(d.total);
          setShownPage(d.page);
          setOptions(d.options);
          setCanUndo(Boolean(d.canUndo));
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
  }, [query, action, entity, userId, page, pageSize, order, reloadKey]);

  async function undo(event: Event) {
    const ok = await confirm({
      title: he.audit.undoTitle,
      body: he.audit.undoBody,
      confirmLabel: he.audit.undo,
      cancelLabel: he.audit.undoKeep,
      danger: true,
    });
    if (!ok) return;
    setBusyId(event.id);
    setError(null);
    try {
      const res = await fetch("/api/audit/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.audit.undoDone, "success");
      setReloadKey((value) => value + 1);
    } catch (err) {
      const message = humanError(err instanceof Error ? err.message : he.common.error);
      setError(message);
      toast(message, "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Page>
      <PageHeader title={he.audit.title} subtitle={he.audit.subtitle} />
      {canUndo && <p className="page-sub">{he.audit.undoNote}</p>}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        values={values}
        onValueChange={setValue}
        fields={[
          {
            id: "user",
            label: he.audit.user,
            options: options.people.map((person) => ({
              value: person.id,
              label: person.name,
            })),
          },
          {
            id: "action",
            label: he.audit.action,
            options: options.actions.map((item) => ({
              value: item,
              label: labelOf(actionLabels, item),
            })),
          },
          {
            id: "entity",
            label: he.audit.entity,
            options: options.entities.map((item) => ({
              value: item,
              label: labelOf(entityLabels, item),
            })),
          },
        ]}
      />

      {error && <Banner tone="danger">{error}</Banner>}

      {loading && <WaitingNotice />}

      {!loading && events.length === 0 && (
        <p className="page-sub">{he.audit.empty}</p>
      )}

      {events.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <SortHeader column="date" sort={sort} onSort={setSort}>{he.audit.date}</SortHeader>
                <SortHeader column="time" sort={sort} onSort={setSort}>{he.audit.time}</SortHeader>
                <SortHeader column="user" sort={sort} onSort={setSort}>{he.audit.user}</SortHeader>
                <SortHeader column="action" sort={sort} onSort={setSort}>{he.audit.action}</SortHeader>
                <SortHeader column="entity" sort={sort} onSort={setSort}>{he.audit.entity}</SortHeader>
                <SortHeader column="detail" sort={sort} onSort={setSort}>{he.audit.detail}</SortHeader>
                {(canUndo || events.some((event) => event.undone)) && (
                  <th>{he.audit.undo}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {events.map((event) => {
                const stamp = formatWarehouseStamp(event.createdAt);
                return (
                  <tr key={event.id}>
                    <td>
                      <Ltr>{stamp.date}</Ltr>
                    </td>
                    <td>
                      <Ltr>{stamp.time}</Ltr>
                    </td>
                    <td className="font-medium">{event.userName ?? "—"}</td>
                    <td>
                      <Badge tone={actionTone(event.action)}>{labelOf(actionLabels, event.action)}</Badge>
                    </td>
                    <td>{labelOf(entityLabels, event.entityType)}</td>
                    <td className="max-w-xs break-words">{event.detail || "—"}</td>
                    {(canUndo || events.some((item) => item.undone)) && (
                      <td>
                        {event.undone ? (
                          <Badge tone="neutral">{he.audit.undone}</Badge>
                        ) : canUndo && reversibleAuditAction(event.action) ? (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void undo(event)}
                            className="btn btn-danger"
                          >
                            {busyId === event.id ? he.common.waiting : he.audit.undo}
                          </button>
                        ) : null}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination total={total} page={shownPage} onPage={setPage} />
        </div>
      )}
    </Page>
  );
}

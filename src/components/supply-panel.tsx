"use client";

import { useState } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { LoadError } from "@/components/load-error";
import { useSortedPages } from "@/components/sort-table";
import { Badge, Ltr, TextInput } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { DEFAULT_LEAD_DAYS, MAX_LEAD_DAYS, usualLeadDays, type LeadTime, type OpenPurchase } from "@/domain/supply";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";
import { shortDay } from "@/lib/short-day";
import { useLoaded } from "@/lib/use-loaded";
import { warehouseDay } from "@/lib/warehouse-time";

const text = he.supply;
type Supply = { leadTimes: LeadTime[]; open: OpenPurchase[] };

/** Delivery times and expected arrivals. The forecast uses them, so a change here recalculates it. */
export function SupplyPanel({ onChanged }: { onChanged: () => void }) {
  const { toast } = useFeedback();
  const { data, error, reload } = useLoaded<Supply>("/api/supply");

  async function save(change: Record<string, unknown>) {
    try {
      await sendJson("/api/supply", change);
      toast(text.saved, "success");
      reload();
      onChanged();
    } catch (cause) {
      toast(messageOf(cause), "error");
      reload();
    }
  }

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return null;
  return (
    <>
      <OpenOrders rows={data.open} onSave={save} />
      <LeadTimes rows={data.leadTimes} onSave={save} />
    </>
  );
}

type Save = (change: Record<string, unknown>) => Promise<void>;

function Item({ row }: { row: { description: string; sku: string } }) {
  return (
    <>
      <div className="font-bold">{row.description}</div>
      <div className="page-sub"><Ltr>{row.sku}</Ltr></div>
    </>
  );
}

function OpenOrders({ rows, onSave }: { rows: OpenPurchase[]; onSave: Save }) {
  const today = warehouseDay();
  const { pageRows, pager, th } = useSortedPages(
    rows,
    {
      item: (row) => row.description,
      supplier: (row) => row.supplier,
      quantity: (row) => row.quantity,
      ordered: (row) => row.orderedOn,
      expected: (row) => row.expectedOn,
    },
    { first: "expected:asc" },
  );
  return (
    <CollapsibleCard id="open-purchases" title={text.openTitle} count={rows.length} hint={text.openHint}>
      {rows.length === 0 ? (
        <p>{text.noOpen}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {th("item", text.item, { width: "28%" })}
                {th("supplier", text.supplier)}
                {th("quantity", text.quantity)}
                {th("ordered", text.ordered)}
                {th("expected", text.expected, { width: "26%" })}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr key={`${row.id}:${row.productId}`}>
                  <td><Item row={row} /></td>
                  <td>{row.supplier}</td>
                  <td>{row.quantity}</td>
                  <td><Ltr>{shortDay(row.orderedOn)}</Ltr></td>
                  <td>
                    <Editable
                      key={row.expectedOn}
                      type="date"
                      label={`${text.expected}: ${row.description}`}
                      saved={row.expectedOn}
                      onSave={(value) => onSave({ purchaseOrderId: row.id, expectedOn: value || null })}
                    />
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {row.expectedOn < today && <Badge tone="danger">{text.late}</Badge>}
                      {row.manual ? (
                        <button
                          type="button"
                          className="page-sub underline"
                          onClick={() => void onSave({ purchaseOrderId: row.id, expectedOn: null })}
                        >
                          {text.backToAuto}
                        </button>
                      ) : (
                        <span className="page-sub">{text.auto}</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pager}
        </div>
      )}
    </CollapsibleCard>
  );
}

function LeadTimes({ rows, onSave }: { rows: LeadTime[]; onSave: Save }) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const shown = rows.filter((row) => `${row.sku} ${row.description}`.toLowerCase().includes(needle));
  const { pageRows, pager, th } = useSortedPages(
    shown,
    {
      item: (row) => row.description,
      average: (row) => row.averageDays,
      deliveries: (row) => row.deliveries,
      used: (row) => usualLeadDays(row) ?? DEFAULT_LEAD_DAYS,
    },
    { resetKey: needle },
  );
  return (
    <CollapsibleCard id="lead-times" title={text.leadTitle} hint={text.leadHint}>
      <TextInput
        type="search"
        aria-label={he.forecast.search}
        placeholder={he.forecast.search}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {th("item", text.item, { width: "34%" })}
              {th("average", text.average)}
              {th("deliveries", text.deliveries)}
              {th("used", text.used, { width: "28%" })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={4}>{he.forecast.empty}</td>
              </tr>
            )}
            {pageRows.map((row) => (
              <tr key={row.productId}>
                <td><Item row={row} /></td>
                <td>{row.averageDays === null ? "—" : he.forecast.days(row.averageDays)}</td>
                <td>{row.deliveries}</td>
                <td>
                  <Editable
                    key={String(row.manualDays)}
                    type="number"
                    label={`${text.used}: ${row.description}`}
                    saved={row.manualDays === null ? "" : String(row.manualDays)}
                    placeholder={String(row.averageDays ?? DEFAULT_LEAD_DAYS)}
                    onSave={(value) => onSave({ productId: row.productId, days: value === "" ? null : Number(value) })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pager}
      </div>
    </CollapsibleCard>
  );
}

/** Saves on Enter or on leaving the field, and only when the value changed. */
function Editable({
  type,
  label,
  saved,
  placeholder,
  onSave,
}: {
  type: "date" | "number";
  label: string;
  saved: string;
  placeholder?: string;
  onSave: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState(saved);
  return (
    <TextInput
      type={type}
      dir="ltr"
      aria-label={label}
      className="max-w-44"
      placeholder={placeholder}
      {...(type === "number" ? { min: 1, max: MAX_LEAD_DAYS, inputMode: "numeric" as const } : {})}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      onBlur={(event) => {
        if (value === saved || !event.currentTarget.reportValidity()) return;
        // A date is cleared with its own button, so an empty one is an unfinished edit.
        if (type === "date" && value === "") return setValue(saved);
        void onSave(value);
      }}
    />
  );
}

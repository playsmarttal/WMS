"use client";

import { useCallback, useEffect, useState } from "react";
import { DataTable, RowButton } from "@/components/data-table";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { FloorButton } from "@/components/floor-button";
import { ScreenGate } from "@/components/screen-gate";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { matchesTableFilters } from "@/domain/table-filters";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

type Parcel = {
  id: string;
  tracking: string | null;
  externalId: string;
  recipientName: string;
  shipCity: string;
  labelUrl: string | null;
  deliveryMethod?: string;
  deliveryInstruction?: string | null;
};

const handoverFilters: ColumnFilter[] = [
  { id: "tracking", label: he.handover.tracking },
  { id: "order", label: he.handover.order },
  { id: "recipient", label: he.handover.recipient },
  { id: "city", label: he.handover.city },
];

export default function HandoverPage() {
  return (
    <ScreenGate screen="handover">
      <HandoverDesk />
    </ScreenGate>
  );
}

function HandoverDesk() {
  const { toast } = useFeedback();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const { search, setSearch, values, setValue } = useTableFilters();

  const load = useCallback(() => {
    fetch("/api/handover/list")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        setParcels(data.parcels);
      })
      .catch((err: Error) => toast(humanError(err.message), "error"))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function scan(code: string) {
    const value = code.trim();
    if (!value) return;
    setBusy(true);
    try {
      const res = await fetch("/api/handover/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.handover.handed, "success");
      setTracking("");
      load();
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
    } finally {
      setBusy(false);
    }
  }

  const visible = parcels.filter((parcel) =>
    matchesTableFilters(
      `${parcel.tracking ?? ""} ${parcel.externalId} ${parcel.recipientName} ${parcel.shipCity}`,
      search,
      [
        { query: values.tracking ?? "", text: parcel.tracking ?? "" },
        { query: values.order ?? "", text: parcel.externalId },
        { query: values.recipient ?? "", text: parcel.recipientName },
        { query: values.city ?? "", text: parcel.shipCity },
      ],
    ),
  );

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">{he.handover.title}</h1>
      <p className="mt-1 text-zinc-600">{he.handover.subtitle}</p>

      <form
        className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void scan(tracking);
        }}
      >
        <label className="block flex-1 text-sm font-medium text-zinc-700">
          {he.handover.tracking}
          <input
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
            placeholder="PS-SIM-…"
            className="floor-input mt-1 w-full font-mono"
            autoFocus
          />
        </label>
        <FloorButton type="submit" icon="handover" disabled={busy}>
          {busy ? he.common.waitingTitle : he.handover.scan}
        </FloorButton>
      </form>

      {(loading || busy) && <WaitingNotice />}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        fields={handoverFilters}
        values={values}
        onValueChange={setValue}
      />

      {!loading && (
        <DataTable
          rows={visible}
          empty={he.handover.empty}
          columns={[
            {
              header: he.handover.tracking,
              cell: (parcel) => parcel.tracking ?? "—",
              className: "font-mono font-semibold",
            },
            { header: he.handover.order, cell: (parcel) => parcel.externalId },
            { header: he.handover.recipient, cell: (parcel) => parcel.recipientName },
            { header: he.handover.city, cell: (parcel) => parcel.shipCity },
            {
              header: "מסירה",
              cell: (parcel) =>
                `${parcel.deliveryMethod ?? "courier"}${parcel.deliveryInstruction ? ` · ${parcel.deliveryInstruction}` : ""}`,
            },
            {
              header: he.handover.label,
              cell: (parcel) =>
                parcel.labelUrl ? (
                  <a href={parcel.labelUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                    {he.handover.label}
                  </a>
                ) : (
                  "—"
                ),
            },
            {
              header: he.handover.hand,
              cell: (parcel) => (
                <RowButton
                  icon="handover"
                  tone="green"
                  disabled={busy || !parcel.tracking}
                  onClick={() => void scan(parcel.tracking ?? "")}
                >
                  {he.handover.hand}
                </RowButton>
              ),
            },
          ]}
        />
      )}
    </main>
  );
}

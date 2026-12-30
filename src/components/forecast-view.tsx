"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ForecastChart } from "@/components/forecast-chart";
import { Icon } from "@/components/icons";
import { HistoryNotice, LoadFailure } from "@/components/bi-notices";
import { Badge, Banner, Chip, Field, Ltr, Select } from "@/components/ui";
import { Kpi } from "@/components/kpi";
import { useSort } from "@/components/sort-table";
import { SupplyPanel } from "@/components/supply-panel";
import { WaitingNotice } from "@/components/waiting-notice";
import type { ForecastResult, ForecastRow, OrderState } from "@/domain/forecast";
import type { ForecastAnswer, ForecastSource } from "@/domain/forecast-data";
import type { StatusTone } from "@/domain/status-tone";
import { he } from "@/i18n/he";
import { shortDay } from "@/lib/short-day";

const text = he.forecast;
const LEAD_DAYS = [7, 14, 21, 30, 45, 60, 90];
const COVER_DAYS = [14, 28, 42, 60, 90, 120];
const STATE_TONE: Record<OrderState, StatusTone> = {
  now: "danger",
  soon: "warning",
  ok: "success",
  no_sales: "neutral",
};

export function ForecastView({
  source,
  onSource,
}: {
  source: ForecastSource;
  onSource: (source: ForecastSource) => void;
}) {
  const [leadDays, setLeadDays] = useState(14);
  const [coverDays, setCoverDays] = useState(28);
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<ForecastAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = `${source}:${leadDays}:${coverDays}:${attempt}`;
  const [settled, setSettled] = useState<string | null>(null);
  const loading = settled !== request;

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/forecast?source=${source}&leadDays=${leadDays}&coverDays=${coverDays}`, { signal: stop.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error(data?.error ?? text.loadError);
        setAnswer(data);
        setError(null);
        setSettled(request);
      })
      .catch((cause: Error) => {
        if (stop.signal.aborted) return;
        setError(cause.message || text.loadError);
        setSettled(request);
      });
    return () => stop.abort();
  }, [source, leadDays, coverDays, request]);

  // An answer for the other source must never appear under this source's label.
  const current = answer?.source === source ? answer : null;

  return (
    <>
      <HistoryNotice answer={current && { ...current, ready: Boolean(current.forecast) }} source={source} onSource={onSource} />
      {error && !loading && <LoadFailure message={error} onRetry={() => setAttempt((count) => count + 1)} />}
      {loading && !current && <WaitingNotice />}

      {current?.forecast && !error && (
        <>
          <div className="flex flex-wrap gap-3">
            <Field label={text.leadDefault}>
              <Select value={leadDays} onChange={(event) => setLeadDays(Number(event.target.value))}>
                {LEAD_DAYS.map((days) => (
                  <option key={days} value={days}>{text.days(days)}</option>
                ))}
              </Select>
            </Field>
            <Field label={text.cover}>
              <Select value={coverDays} onChange={(event) => setCoverDays(Number(event.target.value))}>
                {COVER_DAYS.map((days) => (
                  <option key={days} value={days}>{text.days(days)}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <Results forecast={current.forecast} purchases={current.purchases} />
          </div>
        </>
      )}
      <SupplyPanel onChanged={() => setAttempt((count) => count + 1)} />
    </>
  );
}

type Purchases = ForecastAnswer["purchases"];

function Results({ forecast, purchases }: { forecast: ForecastResult; purchases: Purchases }) {
  const { rows, accuracy, seasons, today } = forecast;
  const [onlyOrder, setOnlyOrder] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detail = useRef<HTMLElement>(null);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (!onlyOrder || row.state === "now" || row.state === "soon") &&
        (!needle || `${row.sku} ${row.description}`.toLowerCase().includes(needle)),
    );
  }, [rows, onlyOrder, search]);
  const sorted = useSort(shown, {
    item: (row) => row.description,
    state: (row) => ["now", "soon", "ok", "no_sales"].indexOf(row.state),
    suggested: (row) => row.suggestedQty,
    orderBy: (row) => row.orderByDay,
    stockout: (row) => row.stockoutDay,
    available: (row) => row.available,
  }, "state:asc");
  const selected = shown.find((row) => row.productId === selectedId) ?? shown[0] ?? null;
  const count = (state: OrderState) => rows.filter((row) => row.state === state).length;

  function choose(row: ForecastRow) {
    setSelectedId(row.productId);
    if (window.matchMedia("(max-width: 899px)").matches) {
      detail.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <>
      <div className="kpi-row">
        <Kpi label={text.orderNow} value={String(count("now"))} />
        <Kpi label={text.orderSoon} value={String(count("soon"))} />
        <Kpi
          label={text.suggestedUnits}
          value={rows.reduce((total, row) => total + row.suggestedQty, 0).toLocaleString("en-US")}
        />
        <Kpi
          label={text.error}
          value={accuracy ? `${accuracy.errorPct}%` : "—"}
          hint={accuracy ? text.errorHint(accuracy.weeks, accuracy.averageErrorPct) : text.noError}
        />
      </div>

      {seasons.length > 0 && (
        <Banner tone="info" title={text.seasonsTitle}>
          {seasons.map((season) => (
            <p key={season.id}>
              {text.season(he.bi.seasonNames[season.id], season.liftPct, shortDay(season.startsOn))}
            </p>
          ))}
        </Banner>
      )}

      <div className="two-col">
        <section className="card">
          <div className="card-pad flex flex-wrap items-center gap-3">
            <label className="search-field flex-1">
              <Icon name="search" size={16} />
              <input
                value={search}
                aria-label={text.search}
                placeholder={text.search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <Chip active={onlyOrder} onClick={() => setOnlyOrder(true)}>{text.filterOrder}</Chip>
            <Chip active={!onlyOrder} onClick={() => setOnlyOrder(false)}>{text.filterAll}</Chip>
          </div>
          <div className="table-wrap rounded-none border-0">
            <table className="data-table forecast-table">
              <thead>
                <tr>
                  {sorted.th("item", text.item)}
                  {sorted.th("state", text.state)}
                  {sorted.th("suggested", text.suggested)}
                  {sorted.th("orderBy", text.orderBy)}
                  {sorted.th("stockout", text.stockout)}
                  {sorted.th("available", text.available)}
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6}>{onlyOrder && !search.trim() ? text.emptyOrder : text.empty}</td>
                  </tr>
                )}
                {sorted.rows.map((row) => (
                  <tr
                    key={row.productId}
                    className={`cursor-pointer ${row === selected ? "is-selected" : ""}`}
                    onClick={() => choose(row)}
                  >
                    <td>
                      <button type="button" className="forecast-item" aria-pressed={row === selected}>
                        {row.description}
                      </button>
                      <div className="page-sub"><Ltr>{row.sku}</Ltr></div>
                    </td>
                    <td><Badge tone={STATE_TONE[row.state]}>{text.states[row.state]}</Badge></td>
                    <td>
                      <span className="font-bold">{row.suggestedQty || "—"}</span>
                      {purchases[row.productId]?.increase && <div className="page-sub">{text.addToOpen}</div>}
                    </td>
                    <td>{orderByText(row, today)}</td>
                    <td>{stockoutText(row)}</td>
                    <td>
                      <Ltr>{row.available}</Ltr>
                      {row.incoming > 0 && <div className="page-sub">{text.onTheWay(row.incoming)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {selected && (
          <aside ref={detail} className="card card-pad forecast-detail space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{selected.description}</h2>
                <p className="page-sub"><Ltr>{selected.sku}</Ltr></p>
              </div>
              <Badge tone={STATE_TONE[selected.state]}>{text.states[selected.state]}</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>{text.next28}</span>
              <span className="font-bold">{selected.next28}</span>
            </div>
            <ForecastChart
              key={selected.productId}
              row={selected}
              historyWeeks={forecast.historyWeeks}
              forecastWeeks={forecast.forecastWeeks}
            />
            <div className="flex items-center justify-between text-sm">
              <span>{text.lead}</span>
              <span className="font-bold">{selected.leadDays ? text.days(selected.leadDays) : text.leadNotSet}</span>
            </div>
            {purchases[selected.productId] && <Purchase advice={purchases[selected.productId]} />}
            {selected.suggestedQty > 0 && <Why row={selected} />}
          </aside>
        )}
      </div>
    </>
  );
}

/** What to do with the purchase orders that are already on their way. */
function Purchase({ advice: { open, increase, gap } }: { advice: Purchases[string] }) {
  return (
    <div className="space-y-2">
      <h3 className="font-bold">{text.openOrders}</h3>
      <ul className="space-y-1 text-sm">
        {open.map((order) => (
          <li key={order.id} className="flex justify-between gap-3">
            <span>{order.supplier} · <Ltr>{shortDay(order.expectedOn)}</Ltr></span>
            <span className="font-bold">{order.quantity}</span>
          </li>
        ))}
      </ul>
      {gap && <Banner tone="danger">{text.gap(shortDay(gap.from), shortDay(gap.until))}</Banner>}
      {increase && (
        <Banner tone="warning">
          {text.increase(open.find((order) => order.id === increase.id)?.supplier ?? "", increase.quantity)}
        </Banner>
      )}
    </div>
  );
}

function Why({ row }: { row: ForecastRow }) {
  const lines: Array<[string, string]> = [
    [text.whyDemand, String(row.reason.demand)],
    [text.whySafety, `+${row.reason.safety}`],
    row.reason.position < 0
      ? [text.whyPromised, `+${-row.reason.position}`]
      : [text.whyPosition, `−${row.reason.position}`],
  ];
  return (
    <div>
      <h3 className="font-bold">{text.whyTitle}</h3>
      <dl className="mt-2 space-y-1 text-sm">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd><Ltr>{value}</Ltr></dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-[var(--border)] pt-2 font-bold">
          <dt>{text.suggested}</dt>
          <dd>{row.suggestedQty}</dd>
        </div>
      </dl>
    </div>
  );
}

function orderByText(row: ForecastRow, today: string) {
  if (row.state === "no_sales") return "—";
  if (!row.orderByDay) return text.beyond;
  return row.orderByDay === today ? text.today : <Ltr>{shortDay(row.orderByDay)}</Ltr>;
}

function stockoutText(row: ForecastRow) {
  if (row.available <= 0) return text.out;
  if (row.state === "no_sales") return "—";
  return row.stockoutDay ? <Ltr>{shortDay(row.stockoutDay)}</Ltr> : text.beyond;
}

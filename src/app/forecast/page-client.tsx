"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ForecastChart } from "@/components/forecast-chart";
import { Icon } from "@/components/icons";
import { ScreenGate } from "@/components/screen-gate";
import { Badge, Banner, Button, Card, Chip, Field, Ltr, Page, PageHeader, Select } from "@/components/ui";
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

export default function ForecastPage() {
  return (
    <ScreenGate screen="forecast">
      <Forecast />
    </ScreenGate>
  );
}

function Forecast() {
  const [source, setSource] = useState<ForecastSource>("real");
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
    <Page>
      <PageHeader title={text.title} subtitle={text.subtitle} />

      {source === "sample" && (
        <Banner tone="warning" title={text.sampleTitle}>
          <p>{text.sampleBody}</p>
          <Button tone="secondary" className="mt-3" onClick={() => setSource("real")}>
            {text.showReal}
          </Button>
        </Banner>
      )}

      {error && !loading && (
        <Banner tone="danger" title={text.loadError}>
          <p>{error}</p>
          <Button tone="secondary" className="mt-3" onClick={() => setAttempt((count) => count + 1)}>
            {text.retry}
          </Button>
        </Banner>
      )}

      {loading && !current && <WaitingNotice />}

      {current && !current.forecast && (
        <Banner tone="info" title={text.notReadyTitle}>
          <p>{text.notReadyBody(current.historyWeeks, current.neededWeeks)}</p>
          <Button className="mt-3" onClick={() => setSource("sample")}>
            {text.showSample}
          </Button>
        </Banner>
      )}

      {current?.forecast && !error && (
        <>
          <div className="flex flex-wrap gap-3">
            <Field label={text.lead}>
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
            <Results forecast={current.forecast} />
          </div>
        </>
      )}
    </Page>
  );
}

function Results({ forecast }: { forecast: ForecastResult }) {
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
              {text.season(text.seasonNames[season.id], season.liftPct, shortDay(season.startsOn))}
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
                  <th>{text.item}</th>
                  <th>{text.state}</th>
                  <th>{text.suggested}</th>
                  <th>{text.orderBy}</th>
                  <th>{text.stockout}</th>
                  <th>{text.available}</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6}>{onlyOrder && !search.trim() ? text.emptyOrder : text.empty}</td>
                  </tr>
                )}
                {shown.map((row) => (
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
                    <td className="font-bold">{row.suggestedQty || "—"}</td>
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
            {selected.suggestedQty > 0 && <Why row={selected} />}
          </aside>
        )}
      </div>
    </>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <div className="text-sm font-medium">{label}</div>
      <div className="stat-number"><Ltr>{value}</Ltr></div>
      {hint && <p className="page-sub">{hint}</p>}
    </Card>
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

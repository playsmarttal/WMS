"use client";

import { useState, type ReactNode } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { ColumnChart } from "@/components/column-chart";
import { LoadError } from "@/components/load-error";
import { PeriodPicker } from "@/components/period-picker";
import { ScreenGate } from "@/components/screen-gate";
import { SALES_METRICS, SeriesOverlay } from "@/components/series-overlay";
import { StatusLink } from "@/components/status-link";
import { Badge, Button, Card, Ltr, Page, PageHeader } from "@/components/ui";
import { useSort } from "@/components/sort-table";
import { WaitingNotice } from "@/components/waiting-notice";
import type { InfluencerSales, LowStock, ProductSales, Report, ReportProduct, StageCount } from "@/domain/report";
import { he } from "@/i18n/he";
import { lastDays, type Period } from "@/lib/period";
import { useLoaded } from "@/lib/use-loaded";
import { warehouseDay } from "@/lib/warehouse-time";

const text = he.report;
const FIRST_ROWS = 6;

const money = (value: number) => `₪${Math.round(value).toLocaleString("en-US")}`;
const whole = (value: number) => value.toLocaleString("en-US");

export default function ReportsPage() {
  return (
    <ScreenGate screen="reports">
      <Reports />
    </ScreenGate>
  );
}

function Reports() {
  const [today] = useState(() => warehouseDay());
  const [period, setPeriod] = useState(() => lastDays(today, 28));
  const [open, setOpen] = useState<Period | null>(null);
  const [product, setProduct] = useState<ProductSales | null>(null);
  const { data: report, error, loading, reload } = useLoaded<Report>(
    `/api/reports?from=${period.from}&to=${period.to}`,
  );

  return (
    <Page>
      <PageHeader
        title={text.title}
        subtitle={text.subtitle}
      />
      {error && <LoadError message={error} onRetry={reload} />}
      {loading && !report && <WaitingNotice />}

      {report && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">{text.nowTitle}</h2>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Stages rows={report.stages} />
            <Low rows={report.lowStock} />
          </div>
        </section>
      )}

      {/* Stays on screen after an error, so another period can be chosen. */}
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">{text.periodTitle}</h2>
        <PeriodPicker period={period} today={today} onChange={setPeriod} />
        {report && (
          <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <Totals report={report} />
            {report.totals.orders === 0 ? (
              <Card>{text.noSales}</Card>
            ) : (
              <Card>
                <ColumnChart
                  title={report.sales[0].from === report.sales[0].to ? text.perDay : text.perWeek}
                  valueLabel={text.revenue}
                  buckets={report.sales}
                  format={money}
                  onPick={(bucket) => setOpen({ from: bucket.from, to: bucket.to })}
                />
              </Card>
            )}
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Best rows={report.bestSellers} onOpen={setProduct} />
              <Idle rows={report.idleStock} />
            </div>
            <Influencers rows={report.influencers} />
          </div>
        )}
      </section>
      {open && (
        <SeriesOverlay
          title={text.periodTitle}
          query="kind=sales"
          metrics={SALES_METRICS}
          period={open}
          onClose={() => setOpen(null)}
        />
      )}
      {product && (
        <SeriesOverlay
          title={`${product.description} · \u2066${product.sku}\u2069`}
          query={`kind=sales&id=${product.productId}`}
          metrics={SALES_METRICS}
          first="units"
          period={period}
          today={today}
          onClose={() => setProduct(null)}
        />
      )}
    </Page>
  );
}

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <CollapsibleCard id={`report:${title}`} title={title} hint={hint}>
      {children}
    </CollapsibleCard>
  );
}

function Stages({ rows }: { rows: StageCount[] }) {
  const open = rows.filter((row) => row.count > 0);
  const top = Math.max(1, ...open.map((row) => row.count));
  return (
    <Panel title={text.stages} hint={text.stagesHint}>
      {open.length === 0 ? (
        <p>{text.noOpen}</p>
      ) : (
        <>
          <div className="chart-key">
            <span><i />{text.fresh}</span>
            <span><i className="rank-fill-late" />{text.late}</span>
          </div>
          <ul className="rank-list">
            {open.map((row) => (
              <li key={row.status} className="rank-row">
                <span>
                  <StatusLink status={row.status} />
                  {row.late > 0 && (
                    <span className="page-sub"> · {text.lateCount(row.late)} · {text.oldest(row.oldestHours)}</span>
                  )}
                </span>
                <strong>{row.count}</strong>
                <span className="rank-track" aria-hidden>
                  {row.count > row.late && (
                    <span className="rank-fill" style={{ width: `${((row.count - row.late) / top) * 100}%` }} />
                  )}
                  {row.late > 0 && (
                    <span className="rank-fill rank-fill-late" style={{ width: `${(row.late / top) * 100}%` }} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

/** The first rows, and the rest on request. */
function useFirstRows<T>(rows: T[]) {
  const [all, setAll] = useState(false);
  return {
    shown: all ? rows : rows.slice(0, FIRST_ROWS),
    more:
      !all && rows.length > FIRST_ROWS ? (
        <Button tone="secondary" onClick={() => setAll(true)}>
          {text.showAll(rows.length)}
        </Button>
      ) : null,
  };
}

function ProductName({ row }: { row: { sku: string; description: string } }) {
  return (
    <>
      <div className="font-bold">{row.description}</div>
      <div className="page-sub"><Ltr>{row.sku}</Ltr></div>
    </>
  );
}

function Low({ rows }: { rows: LowStock[] }) {
  const sorted = useSort(rows, {
    product: (row) => row.description,
    available: (row) => row.available,
    weekly: (row) => row.weeklyUnits,
    daysLeft: (row) => row.daysLeft,
  }, "daysLeft:asc");
  const { shown, more } = useFirstRows(sorted.rows);
  return (
    <Panel title={text.lowStock} hint={text.lowStockHint}>
      {rows.length === 0 ? (
        <p>{text.noLowStock}</p>
      ) : (
        <table className="mini-table">
          <thead>
            <tr>
              {sorted.th("product", text.product)}
              {sorted.th("available", text.available)}
              {sorted.th("weekly", text.weekly)}
              {sorted.th("daysLeft", text.daysLeft)}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.productId}>
                <td><ProductName row={row} /></td>
                <td><Ltr>{whole(row.available)}</Ltr></td>
                <td><Ltr>{row.weeklyUnits.toLocaleString("en-US", { maximumFractionDigits: 1 })}</Ltr></td>
                <td>
                  {row.available <= 0 ? <Badge tone="danger">{text.out}</Badge> : <strong>{row.daysLeft}</strong>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
    </Panel>
  );
}

function Totals({ report: { totals, previous } }: { report: Report }) {
  const tiles = [
    [text.revenue, money(totals.revenue), totals.revenue, previous?.revenue],
    [text.orders, whole(totals.orders), totals.orders, previous?.orders],
    [text.averageOrder, money(totals.averageOrder), totals.averageOrder, previous?.averageOrder],
    [text.units, whole(totals.units), totals.units, previous?.units],
  ] as const;
  return (
    <div className="flex flex-col gap-2">
      <div className="kpi-row">
        {tiles.map(([label, value, now, before]) => (
          <Card key={label}>
            <div className="text-sm font-medium">{label}</div>
            <div className="stat-number"><Ltr>{value}</Ltr></div>
            {before ? <Change value={Math.round((now / before - 1) * 100)} /> : null}
          </Card>
        ))}
      </div>
      <p className="page-sub">
        {text.netHint} {previous ? text.compared : text.notCompared}
      </p>
    </div>
  );
}

function Change({ value }: { value: number }) {
  return (
    <Badge tone={value > 0 ? "success" : value < 0 ? "danger" : "neutral"}>
      <Ltr>{`${value > 0 ? "+" : ""}${value}%`}</Ltr>
    </Badge>
  );
}

function Best({ rows, onOpen }: { rows: ProductSales[]; onOpen: (row: ProductSales) => void }) {
  const top = Math.max(1, ...rows.map((row) => row.units));
  return (
    <Panel title={text.bestSellers} hint={text.bestSellersHint}>
      {rows.length === 0 ? (
        <p>{text.noSales}</p>
      ) : (
        <ul className="rank-list">
          {rows.map((row) => (
            <li key={row.productId} className="rank-row">
              <button type="button" className="text-start" onClick={() => onOpen(row)}>
                <span className="font-bold underline">{row.description}</span>
                <span className="page-sub"> · <Ltr>{money(row.revenue)}</Ltr></span>
              </button>
              <strong>{text.unitsShort(row.units)}</strong>
              <span className="rank-track" aria-hidden>
                <span className="rank-fill" style={{ width: `${(row.units / top) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Idle({ rows }: { rows: ReportProduct[] }) {
  const sorted = useSort(rows, {
    product: (row) => row.description,
    onHand: (row) => row.onHand,
    age: (row) => row.stockAgeDays,
  }, "onHand:desc");
  const { shown, more } = useFirstRows(sorted.rows);
  return (
    <Panel title={text.idle} hint={text.idleHint}>
      {rows.length === 0 ? (
        <p>{text.noIdle}</p>
      ) : (
        <table className="mini-table">
          <thead>
            <tr>
              {sorted.th("product", text.product)}
              {sorted.th("onHand", text.onHand)}
              {sorted.th("age", text.age)}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.productId}>
                <td><ProductName row={row} /></td>
                <td><Ltr>{whole(row.onHand)}</Ltr></td>
                <td>{row.stockAgeDays ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
    </Panel>
  );
}

function Influencers({ rows }: { rows: InfluencerSales[] }) {
  const sorted = useSort(rows, {
    influencer: (row) => row.name,
    orders: (row) => row.orders,
    revenue: (row) => row.revenue,
    discount: (row) => row.discount,
    commission: (row) => (row.known ? row.commission : null),
  }, "revenue:desc");
  return (
    <Panel title={text.influencers} hint={text.influencersHint}>
      {rows.length === 0 ? (
        <p>{text.noInfluencers}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="mini-table">
            <thead>
              <tr>
                {sorted.th("influencer", text.influencer)}
                {sorted.th("orders", text.orders)}
                {sorted.th("revenue", text.revenue)}
                {sorted.th("discount", text.discount)}
                {sorted.th("commission", text.commission)}
              </tr>
            </thead>
            <tbody>
              {sorted.rows.map((row) => (
                <tr key={`${row.known}:${row.name}`}>
                  <td>
                    <div className="font-bold">{row.name}</div>
                    {!row.known && <div className="page-sub">{text.unknownCode}</div>}
                  </td>
                  <td>{row.orders}</td>
                  <td><Ltr>{money(row.revenue)}</Ltr></td>
                  <td><Ltr>{money(row.discount)}</Ltr></td>
                  <td><strong><Ltr>{row.known ? money(row.commission) : "—"}</Ltr></strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

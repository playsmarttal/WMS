"use client";

import { useEffect, useState, type ReactNode } from "react";
import { HistoryNotice, LoadFailure } from "@/components/bi-notices";
import { Kpi } from "@/components/kpi";
import { Badge, Banner, Button, Card, Chip, Ltr } from "@/components/ui";
import { useSort } from "@/components/sort-table";
import { WaitingNotice } from "@/components/waiting-notice";
import { SHOP_CATEGORIES } from "@/db/storefront-catalog";
import type { BiView } from "@/domain/bi-views";
import type { ForecastSource } from "@/domain/forecast-data";
import type { InsightsAnswer } from "@/domain/insights-data";
import type {
  ChannelInsight,
  InfluencerInsight,
  ProductInsight,
  Reason,
  SalesInsights,
  Trend,
} from "@/domain/sales-insights";
import type { StatusTone } from "@/domain/status-tone";
import { he } from "@/i18n/he";
import { shortDay } from "@/lib/short-day";

const text = he.bi;
const PERIODS = [7, 28, 90] as const;
const FIRST_PRODUCTS = 8;

const money = (value: number) => `₪${Math.round(value).toLocaleString("en-US")}`;
const signed = (value: number) => `${value > 0 ? "+" : ""}${value}%`;
const change = (now: number, before: number) => (before > 0 ? Math.round((now / before - 1) * 100) : null);

export function InsightsView({
  view,
  source,
  onSource,
  onStock,
}: {
  view: Exclude<BiView, "operations">;
  source: ForecastSource;
  onSource: (source: ForecastSource) => void;
  onStock: () => void;
}) {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(28);
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<InsightsAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = `${view}:${source}:${days}:${attempt}`;
  const [settled, setSettled] = useState<string | null>(null);
  const loading = settled !== request;

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/insights?view=${view}&source=${source}&days=${days}`, { signal: stop.signal })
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
  }, [view, source, days, request]);

  // An answer for the other source must never appear under this source's label.
  const current = answer?.source === source ? answer : null;
  const insights = current?.insights;

  return (
    <>
      <HistoryNotice answer={current && { ...current, ready: Boolean(insights) }} source={source} onSource={onSource} />
      {error && !loading && <LoadFailure message={error} onRetry={() => setAttempt((count) => count + 1)} />}
      {loading && !current && <WaitingNotice />}
      {insights && !error && (
        <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.period}>
            {PERIODS.map((period) => (
              <Chip key={period} active={period === days} onClick={() => setDays(period)}>
                {text.periods[period]}
              </Chip>
            ))}
            <span className="page-sub">
              <Ltr>{`${shortDay(insights.from)} – ${shortDay(insights.to)}`}</Ltr>
              {insights.comparable && ` · ${text.compared}`}
            </span>
          </div>
          <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            {!insights.comparable && <Banner tone="info">{text.notComparable}</Banner>}
            <Totals insights={insights} view={view} />
            {current.stock && current.stock.now + current.stock.soon > 0 && (
              <Banner tone="warning" title={text.stockTitle}>
                <p>{text.stockBody(current.stock.now, current.stock.soon)}</p>
                <Button tone="secondary" className="mt-3" onClick={onStock}>
                  {text.stockOpen}
                </Button>
              </Banner>
            )}
            {view !== "marketing" && <Channels rows={insights.channels} comparable={insights.comparable} />}
            {view !== "sales" && <Influencers rows={insights.influencers} comparable={insights.comparable} />}
            <Products rows={insights.products} comparable={insights.comparable} />
          </div>
        </>
      )}
    </>
  );
}

function Change({ value }: { value: number | null }) {
  if (value === null) return null;
  const tone: StatusTone = value > 0 ? "success" : value < 0 ? "danger" : "neutral";
  return (
    <Badge tone={tone}>
      <Ltr>{signed(value)}</Ltr>
    </Badge>
  );
}

function Totals({ insights, view }: { insights: SalesInsights; view: BiView }) {
  const { totals, comparable } = insights;
  const before = (value: number | null) => (comparable ? <Change value={value} /> : null);
  const previousAverage = totals.previousOrders ? totals.previousRevenue / totals.previousOrders : 0;
  return (
    <div className="kpi-row">
      <Kpi
        label={text.revenue}
        value={money(totals.revenue)}
        hint={before(change(totals.revenue, totals.previousRevenue))}
      />
      <Kpi
        label={text.orders}
        value={totals.orders.toLocaleString("en-US")}
        hint={before(change(totals.orders, totals.previousOrders))}
      />
      <Kpi
        label={text.averageOrder}
        value={money(totals.averageOrder)}
        hint={before(change(totals.averageOrder, previousAverage))}
      />
      {view !== "sales" && (
        <Kpi label={text.viaInfluencers} value={`${totals.influencerPct}%`} hint={text.ofOrders} />
      )}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {hint && <p className="page-sub">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

function RevenueBar({ value, top }: { value: number; top: number }) {
  return (
    <div className="revenue-cell">
      <span><Ltr>{money(value)}</Ltr></span>
      <span className="report-bar-track" aria-hidden>
        <span className="report-bar-fill" style={{ width: `${top ? Math.max(2, (value / top) * 100) : 0}%` }} />
      </span>
    </div>
  );
}

function Influencers({ rows, comparable }: { rows: InfluencerInsight[]; comparable: boolean }) {
  const active = rows.filter((row) => row.orders > 0 || row.previousOrders > 0);
  const top = Math.max(0, ...active.map((row) => row.revenue));
  const sorted = useSort(active, {
    influencer: (row) => row.name,
    revenue: (row) => row.revenue,
    orders: (row) => row.orders,
    newCustomers: (row) => (row.orders ? row.newCustomerPct : null),
    averageOrder: (row) => (row.orders ? row.averageOrder : null),
    cost: (row) => row.discount + row.commission,
    returnRatio: (row) => (row.discount + row.commission > 0 ? row.revenue / (row.discount + row.commission) : null),
  }, "revenue:desc");
  return (
    <Section title={text.influencers} hint={text.influencersHint}>
      {active.length === 0 ? (
        <p>{text.noInfluencers}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table bi-table">
            <thead>
              <tr>
                {sorted.th("influencer", text.influencer)}
                {sorted.th("revenue", text.revenue)}
                {sorted.th("orders", text.orders)}
                {sorted.th("newCustomers", text.newCustomers)}
                {sorted.th("averageOrder", text.averageOrder)}
                {sorted.th("cost", text.cost)}
                {sorted.th("returnRatio", text.returnRatio)}
              </tr>
            </thead>
            <tbody>
              {sorted.rows.map((row) => {
                const cost = row.commission + row.discount;
                return (
                  <tr key={row.name}>
                    <td>
                      <div className="font-bold">{row.name}</div>
                      <div className="page-sub">
                        {row.known ? row.topProduct && `${text.leading}: ${row.topProduct}` : text.unknownCode}
                      </div>
                    </td>
                    <td><RevenueBar value={row.revenue} top={top} /></td>
                    <td>
                      {row.orders} {comparable && <Change value={change(row.orders, row.previousOrders)} />}
                    </td>
                    <td><Ltr>{row.orders ? `${row.newCustomerPct}%` : "—"}</Ltr></td>
                    <td><Ltr>{row.orders ? money(row.averageOrder) : "—"}</Ltr></td>
                    <td><Ltr>{money(cost)}</Ltr></td>
                    <td><Ltr>{cost > 0 ? `₪${(row.revenue / cost).toFixed(1)}` : "—"}</Ltr></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function Channels({ rows, comparable }: { rows: ChannelInsight[]; comparable: boolean }) {
  const top = Math.max(0, ...rows.map((row) => row.revenue));
  const sorted = useSort(rows, {
    channel: (row) => text.channelNames[row.channel] ?? row.channel,
    revenue: (row) => row.revenue,
    orders: (row) => row.orders,
  }, "revenue:desc");
  return (
    <Section title={text.channels}>
      <div className="table-wrap">
        <table className="data-table bi-table bi-table-narrow">
          <thead>
            <tr>
              {sorted.th("channel", text.channel)}
              {sorted.th("revenue", text.revenue)}
              {sorted.th("orders", text.orders)}
            </tr>
          </thead>
          <tbody>
            {sorted.rows.map((row) => (
              <tr key={row.channel}>
                <td className="font-bold">{text.channelNames[row.channel] ?? row.channel}</td>
                <td><RevenueBar value={row.revenue} top={top} /></td>
                <td>
                  {row.orders} {comparable && <Change value={change(row.orders, row.previousOrders)} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

type ProductTab = "up" | "down" | "best";

function Products({ rows, comparable }: { rows: ProductInsight[]; comparable: boolean }) {
  const [chosen, setChosen] = useState<ProductTab>("up");
  const [all, setAll] = useState(false);
  const tab = comparable ? chosen : "best";
  const moved = (row: ProductInsight) => Math.abs(row.units - row.previousUnits);
  const list =
    tab === "best"
      ? rows.filter((row) => row.units > 0)
      : rows.filter((row) => row.trend === tab).sort((a, b) => moved(b) - moved(a));
  const shown = all ? list : list.slice(0, FIRST_PRODUCTS);

  return (
    <Section title={text.products} hint={comparable ? text.whyHint : undefined}>
      {comparable && (
        <div className="flex flex-wrap gap-2">
          {(["up", "down", "best"] as const).map((id) => (
            <Chip
              key={id}
              active={id === tab}
              onClick={() => {
                setChosen(id);
                setAll(false);
              }}
            >
              {text.tabs[id]}
            </Chip>
          ))}
        </div>
      )}
      {list.length === 0 && <p>{text.emptyProducts[tab]}</p>}
      <ul className="insight-list">
        {shown.map((row) => (
          <li key={row.productId}>
            <div>
              <div className="font-bold">{row.description}</div>
              <div className="page-sub">
                <Ltr>{row.sku}</Ltr> · <Ltr>{money(row.revenue)}</Ltr>
              </div>
            </div>
            <div className="insight-units">
              <span className="font-bold">{text.units(row.units)}</span>
              {comparable && (
                <>
                  <span className="page-sub">{text.unitsBefore(row.previousUnits)}</span>
                  <TrendBadge trend={row.trend} value={row.changePct} />
                </>
              )}
            </div>
            {row.reasons.length > 0 && (
              <div className="insight-why">
                <span className="page-sub">{text.why}</span>
                <ul>
                  {row.reasons.map((reason) => (
                    <li key={reason.kind + ("influencer" in reason ? reason.influencer : "")}>
                      {reasonText(reason, row.trend)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      {list.length > shown.length && (
        <Button tone="secondary" onClick={() => setAll(true)}>
          {text.showMore} ({list.length - shown.length})
        </Button>
      )}
    </Section>
  );
}

/** Small swings are shown in grey, so chance does not look like news. */
function TrendBadge({ trend, value }: { trend: Trend; value: number | null }) {
  if (value === null) return null;
  return (
    <Badge tone={trend === "up" ? "success" : trend === "down" ? "danger" : "neutral"}>
      <Ltr>{signed(value)}</Ltr>
    </Badge>
  );
}

function reasonText(reason: Reason, trend: Trend) {
  const say = text.reasons;
  const up = trend === "up";
  switch (reason.kind) {
    case "season":
      return (reason.ending ? say.seasonOver : say.season)(
        text.seasonNames[reason.season],
        Math.abs(reason.changePct),
      );
    case "influencer":
      return (up ? say.influencerUp : say.influencerDown)(reason.influencer, reason.units, reason.of);
    case "stock":
      return say.stock(reason.days);
    case "restock":
      return say.restock(reason.days);
    case "price":
      return (reason.changePct < 0 ? say.cheaper : say.dearer)(Math.abs(reason.changePct));
    case "bulk":
      return (up ? say.bulkUp : say.bulkDown)(reason.units, reason.of);
    case "new":
      return say.new(shortDay(reason.since));
    case "category":
      return say.category(
        SHOP_CATEGORIES.find((category) => category.id === reason.category)?.label ?? reason.category,
        `\u2066${signed(reason.changePct)}\u2069`,
      );
    case "store_wide":
      return say.storeWide(`\u2066${signed(reason.changePct)}\u2069`);
    case "unknown":
      return say.unknown;
  }
}

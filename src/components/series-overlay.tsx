"use client";

import { useState } from "react";
import { ColumnChart } from "@/components/column-chart";
import { LoadError } from "@/components/load-error";
import { Overlay } from "@/components/overlay";
import { PeriodPicker } from "@/components/period-picker";
import { Button, Chip, Ltr } from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import type { Period } from "@/lib/period";
import type { Series } from "@/lib/series";
import { shortDay } from "@/lib/short-day";
import { useLoaded } from "@/lib/use-loaded";

export type Metric = { id: string; label: string; format: (value: number) => string };

const whole = (value: number) => value.toLocaleString("en-US");
export const SALES_METRICS: Metric[] = [
  { id: "revenue", label: he.report.revenue, format: (value) => `₪${whole(Math.round(value))}` },
  { id: "units", label: he.report.units, format: whole },
  { id: "orders", label: he.report.orders, format: whole },
];
export const countMetric = (label: string): Metric[] => [{ id: "count", label, format: whole }];

/** A chart that opens into smaller steps: a week into days, and a day into hours. */
export function SeriesOverlay({
  title,
  query,
  metrics,
  first = metrics[0].id,
  period: start,
  today,
  onClose,
}: {
  title: string;
  /** What to ask the server for, without the dates. */
  query: string;
  metrics: Metric[];
  first?: string;
  period: Period;
  /** With it, the period can be changed here. */
  today?: string;
  onClose: () => void;
}) {
  const [trail, setTrail] = useState<Period[]>([start]);
  const [metricId, setMetricId] = useState(first);
  const period = trail[trail.length - 1];
  const { data, error, loading, reload } = useLoaded<Series>(`/api/series?${query}&from=${period.from}&to=${period.to}`);
  const metric = metrics.find((row) => row.id === metricId) ?? metrics[0];
  const span = period.from === period.to ? shortDay(period.from) : `${shortDay(period.from)} – ${shortDay(period.to)}`;

  return (
    <Overlay title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {today && trail.length === 1 && (
          <PeriodPicker period={period} today={today} onChange={(next) => setTrail([next])} />
        )}
        <div className="flex flex-wrap items-center gap-3">
          {trail.length > 1 && (
            <Button tone="secondary" onClick={() => setTrail(trail.slice(0, -1))}>
              {he.period.back}
            </Button>
          )}
          <strong><Ltr>{span}</Ltr></strong>
        </div>
        {error && <LoadError message={error} onRetry={reload} />}
        {loading && !data && <WaitingNotice compact />}
        {data && !error && (
          <div className={`flex flex-col gap-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div className="flex flex-wrap gap-2">
              {metrics.map((row) => (
                <Chip key={row.id} active={row === metric} onClick={() => setMetricId(row.id)}>
                  {row.label}: <Ltr>{row.format(data.totals[row.id] ?? 0)}</Ltr>
                </Chip>
              ))}
            </div>
            <ColumnChart
              title={he.period.per[data.unit]}
              valueLabel={metric.label}
              buckets={data.points.map((point) => ({ ...point, value: point.values[metric.id] }))}
              format={metric.format}
              onPick={
                data.unit === "hour" || loading ? undefined : ({ from, to }) => setTrail([...trail, { from, to }])
              }
            />
          </div>
        )}
      </div>
    </Overlay>
  );
}

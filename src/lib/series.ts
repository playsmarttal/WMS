import { bucketDays, periodDays, type DayBucket, type Period } from "@/lib/period";

/** One chart's numbers: per hour for a single day, otherwise per day, or per week when there are many. */
export type SeriesPoint = DayBucket & { values: Record<string, number> };
export type Series = { unit: "hour" | "day" | "week"; points: SeriesPoint[]; totals: Record<string, number> };

/** `rows` hold the hour ("09") for a single day, and the day ("2026-12-30") otherwise. */
export function buildSeries(period: Period, metrics: readonly string[], rows: Array<{ key: string } & Record<string, unknown>>): Series {
  const single = period.from === period.to;
  const valueOf = (row: Record<string, unknown>, metric: string) => Number(row[metric] ?? 0);
  const frame: DayBucket[] = single
    ? Array.from({ length: 24 }, (_, hour) => ({
        ...period,
        label: `${String(hour).padStart(2, "0")}:00`,
        value: 0,
      }))
    : bucketDays(period, new Map());
  const points = frame.map((bucket, index): SeriesPoint => {
    const mine = rows.filter((row) => (single ? Number(row.key) === index : row.key >= bucket.from && row.key <= bucket.to));
    const values = Object.fromEntries(
      metrics.map((metric) => [metric, mine.reduce((sum, row) => sum + valueOf(row, metric), 0)]),
    );
    return { ...bucket, value: values[metrics[0]], values };
  });
  return {
    unit: single ? "hour" : periodDays(period) <= 31 ? "day" : "week",
    points,
    totals: Object.fromEntries(metrics.map((metric) => [metric, points.reduce((sum, point) => sum + point.values[metric], 0)])),
  };
}

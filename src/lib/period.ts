import { z } from "zod";
import { addDays, daysBetween } from "@/domain/forecast";

export const PERIOD_DAYS = [7, 28, 90] as const;
export const MAX_PERIOD_DAYS = 366;

/** Both days are included. */
export type Period = { from: string; to: string };

export const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });

export const periodSchema = z
  .object({ from: daySchema, to: daySchema })
  .refine(({ from, to }) => from <= to && periodDays({ from, to }) <= MAX_PERIOD_DAYS);

export function periodDays({ from, to }: Period) {
  return daysBetween(from, to) + 1;
}

/** The last `days` days, today included. */
export function lastDays(today: string, days: number): Period {
  return { from: addDays(today, 1 - days), to: today };
}

export function previousPeriod(period: Period): Period {
  return { from: addDays(period.from, -periodDays(period)), to: addDays(period.from, -1) };
}

/** `label` replaces the dates, for the hours inside one day. */
export type DayBucket = { from: string; to: string; value: number; label?: string };

/** One bar per day, or per week when there are too many days to read. Empty days stay as zero. */
export function bucketDays(period: Period, byDay: Map<string, number>): DayBucket[] {
  const step = periodDays(period) <= 31 ? 1 : 7;
  const buckets: DayBucket[] = [];
  for (let from = period.from; from <= period.to; from = addDays(from, step)) {
    const end = addDays(from, step - 1);
    const to = end > period.to ? period.to : end;
    let value = 0;
    for (let at = from; at <= to; at = addDays(at, 1)) value += byDay.get(at) ?? 0;
    buckets.push({ from, to, value });
  }
  return buckets;
}

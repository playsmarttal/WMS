export const THROUGHPUT_STEPS = [0.5, 1, 2, 4] as const;
export type ThroughputUnit = "hours" | "days";
export type ThroughputStep = (typeof THROUGHPUT_STEPS)[number];

export type ThroughputBucket = {
  start: string;
  label: string;
  count: number;
};

export function isThroughputStep(value: number): value is ThroughputStep {
  return (THROUGHPUT_STEPS as readonly number[]).includes(value);
}

export function throughputWindowMs(unit: ThroughputUnit, step: ThroughputStep) {
  const bucketMs = step * (unit === "hours" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000);
  const bucketCount = unit === "hours" ? Math.round(12 / step) : Math.round(8 / step);
  return { bucketMs, bucketCount: Math.max(bucketCount, 4) };
}

export function buildThroughputBuckets(
  stamps: Array<Date | string>,
  unit: ThroughputUnit,
  step: ThroughputStep,
  now = new Date(),
): ThroughputBucket[] {
  const { bucketMs, bucketCount } = throughputWindowMs(unit, step);
  const end = now.getTime();
  const start = end - bucketMs * bucketCount;
  const counts = Array.from({ length: bucketCount }, () => 0);

  for (const stamp of stamps) {
    const time = stamp instanceof Date ? stamp.getTime() : new Date(stamp).getTime();
    if (Number.isNaN(time) || time < start || time > end) continue;
    const index = Math.min(bucketCount - 1, Math.floor((time - start) / bucketMs));
    counts[index] += 1;
  }

  return counts.map((count, index) => {
    const bucketStart = new Date(start + index * bucketMs);
    return {
      start: bucketStart.toISOString(),
      label: formatBucketLabel(bucketStart, unit, step),
      count,
    };
  });
}

function formatBucketLabel(date: Date, unit: ThroughputUnit, step: ThroughputStep) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  if (unit === "days" && step >= 1) return `${read("day")}/${read("month")}`;
  return `${read("hour")}:${read("minute")}`;
}

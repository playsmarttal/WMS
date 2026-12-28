export const THROUGHPUT_STEPS = [0.5, 1, 2, 4] as const;
export type ThroughputUnit = "hours" | "days";
export type ThroughputStep = (typeof THROUGHPUT_STEPS)[number];

export type ThroughputBucket = {
  start: string;
  label: string;
  count: number;
};

const ZONE = "Asia/Jerusalem";

export function isThroughputStep(value: number): value is ThroughputStep {
  return (THROUGHPUT_STEPS as readonly number[]).includes(value);
}

export function throughputStepsFor(unit: ThroughputUnit): ThroughputStep[] {
  return unit === "days" ? THROUGHPUT_STEPS.filter((step) => step >= 1) : [...THROUGHPUT_STEPS];
}

export function isThroughputResolution(unit: ThroughputUnit, step: number): step is ThroughputStep {
  return isThroughputStep(step) && throughputStepsFor(unit).includes(step);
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
  const end = alignBucketStart(now, unit, step).getTime() + bucketMs;
  const start = end - bucketMs * bucketCount;
  const counts = Array.from({ length: bucketCount }, () => 0);

  for (const stamp of stamps) {
    const time = stamp instanceof Date ? stamp.getTime() : new Date(stamp).getTime();
    if (Number.isNaN(time) || time < start || time >= end) continue;
    const index = Math.min(bucketCount - 1, Math.floor((time - start) / bucketMs));
    counts[index] += 1;
  }

  return counts.map((count, index) => {
    const bucketStart = new Date(start + index * bucketMs);
    return {
      start: bucketStart.toISOString(),
      label: formatBucketLabel(bucketStart, unit),
      count,
    };
  });
}

function formatBucketLabel(date: Date, unit: ThroughputUnit) {
  const parts = zoneParts(date);
  if (unit === "days") return `${parts.day}/${parts.month}`;
  return `${parts.hour}:${parts.minute}`;
}

function alignBucketStart(now: Date, unit: ThroughputUnit, step: ThroughputStep) {
  const parts = zoneParts(now);
  if (unit === "hours") {
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    const stepMin = step * 60;
    const floored = Math.floor(minutes / stepMin) * stepMin;
    return fromZone(parts.year, parts.month, parts.day, Math.floor(floored / 60), floored % 60);
  }
  const midnight = fromZone(parts.year, parts.month, parts.day, 0, 0);
  if (step === 1) return midnight;
  const dayMs = 24 * 60 * 60 * 1000;
  const epochDay = Math.floor(midnight.getTime() / dayMs);
  const alignedDay = epochDay - (epochDay % step);
  return new Date(alignedDay * dayMs);
}

function zoneParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

function fromZone(year: string, month: string, day: string, hour: number, minute: number) {
  const utcGuess = Date.UTC(Number(year), Number(month) - 1, Number(day), hour, minute);
  const shown = zoneParts(new Date(utcGuess));
  const shownUtc = Date.UTC(
    Number(shown.year),
    Number(shown.month) - 1,
    Number(shown.day),
    Number(shown.hour),
    Number(shown.minute),
  );
  return new Date(utcGuess - (shownUtc - utcGuess));
}

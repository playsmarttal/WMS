const WAREHOUSE_TIME_ZONE = "Asia/Jerusalem";

const warehouseStamp = new Intl.DateTimeFormat("en-GB", {
  timeZone: WAREHOUSE_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function part(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
) {
  return parts.find((item) => item.type === type)?.value ?? "";
}

function twoDigits(value: string) {
  return value.slice(-2).padStart(2, "0");
}

/** Warehouse date `DD/MM/YY` and 24-hour time `HH:MM` in Asia/Jerusalem. */
export function formatWarehouseStamp(value: Date | string | number): {
  date: string;
  time: string;
} {
  const instant = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(instant.getTime())) return { date: "—", time: "—" };

  const parts = warehouseStamp.formatToParts(instant);
  return {
    date: `${twoDigits(part(parts, "day"))}/${twoDigits(part(parts, "month"))}/${twoDigits(part(parts, "year"))}`,
    time: `${twoDigits(part(parts, "hour"))}:${twoDigits(part(parts, "minute"))}`,
  };
}

/** Today in the warehouse, as `YYYY-MM-DD`. */
export function warehouseDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WAREHOUSE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

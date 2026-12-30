"use client";

import { useState, type KeyboardEvent } from "react";
import { Ltr } from "@/components/ui";
import { he } from "@/i18n/he";
import type { DayBucket } from "@/lib/period";
import { shortDay } from "@/lib/short-day";

function niceTop(value: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return [1, 2, 4, 6, 8, 10].map((step) => step * size).find((step) => step >= value && step >= 2) ?? size * 10;
}

const span = (bucket: DayBucket) =>
  bucket.label ?? (bucket.from === bucket.to ? shortDay(bucket.from) : `${shortDay(bucket.from)} – ${shortDay(bucket.to)}`);
const tick = (bucket: DayBucket) => bucket.label ?? shortDay(bucket.from);

/** One column per day or week. Time runs left to right, as in the stock forecast. */
export function ColumnChart({
  title,
  valueLabel,
  buckets,
  format = (value) => value.toLocaleString("en-US"),
  onPick,
}: {
  title: string;
  valueLabel: string;
  buckets: DayBucket[];
  format?: (value: number) => string;
  /** Opens a column, for example a day into its hours. */
  onPick?: (bucket: DayBucket) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceTop(Math.max(0, ...buckets.map((bucket) => bucket.value)));
  const chosen = active === null ? undefined : buckets[active];

  function onKey(event: KeyboardEvent) {
    if (event.key === "Enter" && chosen && onPick) return onPick(chosen);
    const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!move) return;
    event.preventDefault();
    setActive((now) => Math.min(buckets.length - 1, Math.max(0, now === null ? buckets.length - 1 : now + move)));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="min-h-5 text-sm" aria-live="polite">
          {!chosen && onPick && <span className="page-sub">{he.period.pick}</span>}
          {chosen && (
            <>
              <Ltr>{span(chosen)}</Ltr>: <strong><Ltr>{format(chosen.value)}</Ltr></strong>
            </>
          )}
        </p>
      </div>
      <div>
        <div
          className={`columns-plot ${chosen ? "has-active" : ""}`}
          role="group"
          aria-label={title}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          {[1, 0.5].map((part) => (
            <div key={part} className="columns-line" style={{ bottom: `${part * 100}%` }}>
              <span>{(top * part).toLocaleString("en-US", { notation: top >= 10_000 ? "compact" : "standard" })}</span>
            </div>
          ))}
          {buckets.map((bucket, index) => (
            <div
              key={span(bucket)}
              className={`columns-slot ${index === active ? "is-active" : ""} ${onPick ? "is-link" : ""}`}
              onClick={onPick && (() => onPick(bucket))}
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
            >
              <div
                className="columns-bar"
                style={{ height: bucket.value > 0 ? `max(2px, ${(bucket.value / top) * 100}%)` : 0 }}
              />
            </div>
          ))}
        </div>
        <div className="columns-days" aria-hidden>
          <span>{tick(buckets[0])}</span>
          {buckets.length > 2 && <span>{tick(buckets[Math.floor((buckets.length - 1) / 2)])}</span>}
          {buckets.length > 1 && <span>{tick(buckets[buckets.length - 1])}</span>}
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer">{he.period.asTable}</summary>
        <table className="mini-table mt-2">
          <thead>
            <tr>
              <th>{he.period.date}</th>
              <th>{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((bucket) => (
              <tr key={span(bucket)}>
                <td><Ltr>{span(bucket)}</Ltr></td>
                <td><Ltr>{format(bucket.value)}</Ltr></td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

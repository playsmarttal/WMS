"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ForecastRow } from "@/domain/forecast";
import { he } from "@/i18n/he";
import { shortDay } from "@/lib/short-day";

const WIDTH = 420;
const HEIGHT = 200;
const LEFT = 32;
const RIGHT = 8;
const TOP = 12;
const BOTTOM = 24;

function niceTop(value: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return [1, 2, 4, 6, 8, 10].map((step) => step * size).find((step) => step >= value && step >= 4) ?? size * 10;
}

/** Weekly units sold, then the forecast with its likely range. Time runs left to right. */
export function ForecastChart({
  row,
  historyWeeks,
  forecastWeeks,
}: {
  row: ForecastRow;
  historyWeeks: string[];
  forecastWeeks: string[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const weeks = [...historyWeeks, ...forecastWeeks];
  const values = [...row.history, ...row.expected];
  const split = historyWeeks.length;
  const top = niceTop(Math.max(...row.history, ...row.expected.map((value) => value + row.spread)));
  const x = (index: number) => LEFT + (index * (WIDTH - LEFT - RIGHT)) / Math.max(weeks.length - 1, 1);
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM);
  const line = (from: number, to: number) =>
    values
      .slice(from, to)
      .map((value, i) => `${i ? "L" : "M"}${x(from + i).toFixed(1)} ${y(value).toFixed(1)}`)
      .join("");
  const upper = row.expected.map((value, i) => `${x(split + i).toFixed(1)} ${y(value + row.spread).toFixed(1)}`);
  const lower = row.expected.map((value, i) => `${x(split + i).toFixed(1)} ${y(Math.max(0, value - row.spread)).toFixed(1)}`);

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    const index = Math.round(((at - LEFT) / (WIDTH - LEFT - RIGHT)) * (weeks.length - 1));
    setActive(Math.min(weeks.length - 1, Math.max(0, index)));
  }

  function onKey(event: KeyboardEvent<SVGSVGElement>) {
    const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!move) return;
    event.preventDefault();
    setActive((now) => Math.min(weeks.length - 1, Math.max(0, (now ?? split) + move)));
  }

  const future = active !== null && active >= split;
  const shown = active === null ? null : values[active];
  const ticks = [0, Math.floor(split / 2), split, weeks.length - 1];

  return (
    <div className="space-y-2">
      <h3 className="font-bold">{he.forecast.chartTitle}</h3>
      <p className="forecast-legend">
        <span>
          <svg width="20" height="4" aria-hidden><path d="M0 2H20" stroke="var(--info)" strokeWidth="2" /></svg>
          {he.forecast.sold}
        </span>
        <span>
          <svg width="20" height="4" aria-hidden><path d="M0 2H20" stroke="var(--info)" strokeWidth="2" strokeDasharray="5 3" /></svg>
          {he.forecast.expected}
        </span>
        <span>
          <svg width="20" height="10" aria-hidden><rect width="20" height="10" rx="2" fill="var(--info)" opacity="0.18" /></svg>
          {he.forecast.range}
        </span>
      </p>
      <div className="forecast-plot">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          tabIndex={0}
          aria-label={`${he.forecast.chartTitle}: ${row.description}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          {[0, top / 2, top].map((tick) => (
            <g key={tick}>
              <path d={`M${LEFT} ${y(tick)}H${WIDTH - RIGHT}`} stroke="var(--border)" />
              <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end">{tick}</text>
            </g>
          ))}
          <path d={`M${upper.join("L")}L${[...lower].reverse().join("L")}Z`} fill="var(--info)" opacity="0.18" />
          <path d={line(0, split)} fill="none" stroke="var(--info)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <path d={line(Math.max(split - 1, 0), weeks.length)} fill="none" stroke="var(--info)" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
          {ticks.map((tick, i) => (
            <text
              key={tick}
              x={x(tick)}
              y={HEIGHT - 6}
              textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}
            >
              {tick === split ? he.forecast.today : shortDay(weeks[tick])}
            </text>
          ))}
          {active !== null && shown !== null && (
            <g>
              <path d={`M${x(active)} ${TOP}V${HEIGHT - BOTTOM}`} stroke="var(--text-muted)" />
              <circle cx={x(active)} cy={y(shown)} r="5" fill="var(--info)" stroke="var(--surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
        <p className="forecast-tip" aria-live="polite">
          {active !== null && shown !== null && (
            <>
              <strong>{future ? Math.round(shown) : shown}</strong>{" "}
              {future ? he.forecast.expected : he.forecast.sold}
              {future && (
                <>
                  {" "}
                  (<span className="ltr">{Math.round(Math.max(0, shown - row.spread))}–{Math.round(shown + row.spread)}</span>)
                </>
              )}
              {" · "}
              {he.forecast.weekOf}
              <span className="ltr">{shortDay(weeks[active])}</span>
            </>
          )}
        </p>
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-medium">{he.forecast.asTable}</summary>
        <div className="table-wrap mt-2 max-h-64 overflow-y-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{he.forecast.weekOf}</th>
                <th>{he.forecast.sold}</th>
                <th>{he.forecast.expected}</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, i) => (
                <tr key={week}>
                  <td><span className="ltr">{shortDay(week)}</span></td>
                  <td>{i < split ? values[i] : "—"}</td>
                  <td>{i < split ? "—" : Math.round(values[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

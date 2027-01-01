"use client";

import { useState } from "react";
import { Button, Chip, Field, TextInput } from "@/components/ui";
import { he } from "@/i18n/he";
import { lastDays, PERIOD_DAYS, periodSchema, type Period } from "@/lib/period";

const EMPTY: Period = { from: "", to: "" };

/** Any two dates, or a quick period that ends today. Dates typed by hand win until they are cleared. */
export function PeriodPicker({
  period,
  today,
  onChange,
}: {
  period: Period;
  today: string;
  onChange: (period: Period) => void;
}) {
  const presetOf = (value: Period) =>
    PERIOD_DAYS.find((days) => {
      const option = lastDays(today, days);
      return option.from === value.from && option.to === value.to;
    });
  const [preset, setPreset] = useState<number>(() => presetOf(period) ?? PERIOD_DAYS[1]);
  const [custom, setCustom] = useState<Period>(() => (presetOf(period) ? EMPTY : period));
  const isValid = (value: Period) => value.to <= today && periodSchema.safeParse(value).success;
  const applied = isValid(custom);
  const wrong = custom.from !== "" && custom.to !== "" && !applied;

  function type(next: Period) {
    setCustom(next);
    if (isValid(next)) onChange(next);
    // No longer a full range, so the quick period counts again.
    else if (applied) onChange(lastDays(today, preset));
  }

  return (
    <div className="flex flex-wrap items-end gap-3" role="group" aria-label={he.period.label}>
      <Field label={he.period.from}>
        <TextInput
          type="date"
          max={custom.to || today}
          value={custom.from}
          onChange={(event) => type({ ...custom, from: event.target.value })}
        />
      </Field>
      <Field label={he.period.to}>
        <TextInput
          type="date"
          min={custom.from || undefined}
          max={today}
          value={custom.to}
          onChange={(event) => type({ ...custom, to: event.target.value })}
        />
      </Field>
      {(custom.from || custom.to) && (
        <Button tone="secondary" onClick={() => type(EMPTY)}>
          {he.period.clear}
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        {PERIOD_DAYS.map((days) => (
          <Chip
            key={days}
            active={!applied && preset === days}
            onClick={() => {
              setPreset(days);
              setCustom(EMPTY);
              onChange(lastDays(today, days));
            }}
          >
            {he.period.last(days)}
          </Chip>
        ))}
      </div>
      {wrong && (
        <p role="alert" className="page-sub">
          {he.period.invalid}
        </p>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Chip, Field, TextInput } from "@/components/ui";
import { he } from "@/i18n/he";
import { lastDays, PERIOD_DAYS, periodSchema, type Period } from "@/lib/period";

/** Quick periods that end today, or any two dates. */
export function PeriodPicker({
  period,
  today,
  onChange,
}: {
  period: Period;
  today: string;
  onChange: (period: Period) => void;
}) {
  // Holds the dates while they are not a valid period yet.
  const [draft, setDraft] = useState<Period | null>(null);
  const shown = draft ?? period;

  function choose(next: Period) {
    const valid = next.to <= today && periodSchema.safeParse(next).success;
    setDraft(valid ? null : next);
    if (valid) onChange(next);
  }

  return (
    <div className="flex flex-wrap items-end gap-3" role="group" aria-label={he.period.label}>
      <div className="flex flex-wrap gap-2">
        {PERIOD_DAYS.map((days) => {
          const option = lastDays(today, days);
          return (
            <Chip
              key={days}
              active={shown.from === option.from && shown.to === option.to}
              onClick={() => choose(option)}
            >
              {he.period.last(days)}
            </Chip>
          );
        })}
      </div>
      <Field label={he.period.from}>
        <TextInput type="date" max={today} value={shown.from} onChange={(event) => choose({ ...shown, from: event.target.value })} />
      </Field>
      <Field label={he.period.to}>
        <TextInput type="date" max={today} value={shown.to} onChange={(event) => choose({ ...shown, to: event.target.value })} />
      </Field>
      {draft && (
        <p role="alert" className="page-sub">
          {he.period.invalid}
        </p>
      )}
    </div>
  );
}

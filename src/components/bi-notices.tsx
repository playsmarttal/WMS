"use client";

import { Banner, Button } from "@/components/ui";
import type { ForecastSource } from "@/domain/forecast-data";
import { he } from "@/i18n/he";

const text = he.bi;

/** Says when the numbers are made up, or when there are too few real ones. */
export function HistoryNotice({
  answer,
  source,
  onSource,
}: {
  answer: { ready: boolean; historyWeeks: number; neededWeeks: number } | null;
  source: ForecastSource;
  onSource: (source: ForecastSource) => void;
}) {
  if (source === "sample") {
    return (
      <Banner tone="warning" title={text.sampleTitle}>
        <p>{text.sampleBody}</p>
        <Button tone="secondary" className="mt-3" onClick={() => onSource("real")}>
          {text.showReal}
        </Button>
      </Banner>
    );
  }
  if (!answer || answer.ready) return null;
  return (
    <Banner tone="info" title={text.notReadyTitle}>
      <p>{text.notReadyBody(answer.historyWeeks, answer.neededWeeks)}</p>
      <Button className="mt-3" onClick={() => onSource("sample")}>
        {text.showSample}
      </Button>
    </Banner>
  );
}

export function LoadFailure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Banner tone="danger" title={text.loadError}>
      <p>{message}</p>
      <Button tone="secondary" className="mt-3" onClick={onRetry}>
        {text.retry}
      </Button>
    </Banner>
  );
}

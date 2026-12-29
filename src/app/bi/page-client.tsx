"use client";

import { useState } from "react";
import { ForecastView } from "@/components/forecast-view";
import { InsightsView } from "@/components/insights-view";
import { ScreenGate } from "@/components/screen-gate";
import { useSession } from "@/components/session-context";
import { Chip, Page, PageHeader } from "@/components/ui";
import { biViewsFor, type BiView } from "@/domain/bi-views";
import type { ForecastSource } from "@/domain/forecast-data";
import { he } from "@/i18n/he";

export default function BiPage() {
  return (
    <ScreenGate screen="bi">
      <Bi />
    </ScreenGate>
  );
}

function Bi() {
  const { user } = useSession();
  const views = biViewsFor(user?.roles ?? []);
  const [chosen, setChosen] = useState<BiView | null>(null);
  const [source, setSource] = useState<ForecastSource>("real");
  // Falls back to the role's own view, also after switching to another user.
  const view = chosen && views.includes(chosen) ? chosen : views[0];
  if (!view) return null;

  return (
    <Page>
      <PageHeader title={he.bi.title} subtitle={he.bi.subtitles[view]} />
      {views.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={he.bi.viewLabel}>
          {views.map((id) => (
            <Chip key={id} active={id === view} onClick={() => setChosen(id)}>
              {he.bi.views[id]}
            </Chip>
          ))}
        </div>
      )}
      {view === "operations" ? (
        <ForecastView source={source} onSource={setSource} />
      ) : (
        <InsightsView
          key={view}
          view={view}
          source={source}
          onSource={setSource}
          onStock={() => setChosen("operations")}
        />
      )}
    </Page>
  );
}

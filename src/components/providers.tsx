"use client";

import { useEffect, type ReactNode } from "react";
import { SessionProvider } from "@/components/session-context";
import { FeedbackProvider, useFeedback } from "@/components/ui-feedback";
import { prefetchCatalog } from "@/lib/catalog-cache";
import { bindScanOutboxFlush } from "@/lib/scan-outbox";

function LocalPersistenceBootstrap({ children }: { children: ReactNode }) {
  const { toast } = useFeedback();

  useEffect(() => {
    prefetchCatalog();
    return bindScanOutboxFlush((result) => {
      if (result.sent > 0) {
        toast(
          result.remaining > 0
            ? `סונכרנו ${result.sent} סריקות · נותרו ${result.remaining}`
            : `סונכרנו ${result.sent} סריקות מהתור המקומי`,
          "success",
        );
      }
    });
  }, [toast]);

  return children;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <FeedbackProvider>
      <SessionProvider>
        <LocalPersistenceBootstrap>{children}</LocalPersistenceBootstrap>
      </SessionProvider>
    </FeedbackProvider>
  );
}

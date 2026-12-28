"use client";

import { useEffect, type ReactNode } from "react";
import { SessionProvider } from "@/components/session-context";
import { ThemeBootstrap } from "@/components/theme-bootstrap";
import { FeedbackProvider, useFeedback } from "@/components/ui-feedback";
import { prefetchCatalog } from "@/lib/catalog-cache";
import { he } from "@/i18n/he";
import { bindScanOutboxFlush } from "@/lib/scan-outbox";

function LocalPersistenceBootstrap({ children }: { children: ReactNode }) {
  const { toast } = useFeedback();

  useEffect(() => {
    prefetchCatalog();
    return bindScanOutboxFlush((result) => {
      if (result.sent > 0) {
        toast(
          result.remaining > 0
            ? he.common.syncedRemaining
                .replace("{sent}", String(result.sent))
                .replace("{remaining}", String(result.remaining))
            : he.common.synced.replace("{sent}", String(result.sent)),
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
        <ThemeBootstrap />
        <LocalPersistenceBootstrap>{children}</LocalPersistenceBootstrap>
      </SessionProvider>
    </FeedbackProvider>
  );
}

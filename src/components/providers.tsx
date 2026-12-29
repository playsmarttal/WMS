"use client";

import { useEffect, type ReactNode } from "react";
import { ScanOutboxNotice } from "@/components/scan-outbox-notice";
import { SessionProvider } from "@/components/session-context";
import { ThemeBootstrap } from "@/components/theme-bootstrap";
import { FeedbackProvider } from "@/components/ui-feedback";
import { prefetchCatalog } from "@/lib/catalog-cache";

function LocalPersistenceBootstrap({ children }: { children: ReactNode }) {
  useEffect(() => {
    prefetchCatalog();
  }, []);

  return (
    <>
      <ScanOutboxNotice />
      {children}
    </>
  );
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

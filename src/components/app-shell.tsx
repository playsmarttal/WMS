"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { useSession } from "@/components/session-context";
import { WaitingNotice } from "@/components/waiting-notice";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const path = usePathname();
  const router = useRouter();
  const onLogin = path === "/login";

  useEffect(() => {
    if (ready && !user && !onLogin) router.replace("/login");
  }, [ready, user, onLogin, router]);

  // The session starts unresolved, but the page still has to be in the tree.
  // Omitting {children} until then drops the route segment, and Next.js cannot
  // check that the page is ready for instant navigation.
  const waiting = !ready || (!user && !onLogin);

  return (
    <>
      {ready && user && !onLogin && <AppHeader />}
      {waiting && (
        <main className="mx-auto flex w-full max-w-xl flex-1 px-4 py-10">
          <WaitingNotice />
        </main>
      )}
      <div className={waiting ? "hidden" : "contents"}>{children}</div>
    </>
  );
}

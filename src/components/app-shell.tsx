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
  const onLogin = path === "/login" || path.startsWith("/login/");
  const onShopRedirect = path === "/shop" || path.startsWith("/shop/");

  useEffect(() => {
    if (ready && !user && !onLogin && !onShopRedirect) router.replace("/login");
  }, [ready, user, onLogin, onShopRedirect, router]);

  if (onShopRedirect) return children;

  if (!onLogin && (!ready || !user)) {
    return (
      <main className="page">
        <WaitingNotice />
      </main>
    );
  }

  if (onLogin) return children;

  return <AppHeader>{children}</AppHeader>;
}

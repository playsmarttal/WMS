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
  const onShop = path === "/shop" || path.startsWith("/shop/");

  useEffect(() => {
    if (ready && !user && !onLogin && !onShop) router.replace("/login");
  }, [ready, user, onLogin, onShop, router]);

  if (onShop) return children;

  if (!onLogin && (!ready || !user)) {
    return (
      <main className="page">
        <WaitingNotice />
      </main>
    );
  }

  if (onLogin) return children;

  return (
    <div className="app-shell">
      <AppHeader>{children}</AppHeader>
    </div>
  );
}

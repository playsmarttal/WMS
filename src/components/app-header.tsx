"use client";

import { usePathname, useRouter } from "next/navigation";
import { FloorButton, FloorLink } from "@/components/floor-button";
import { SessionSwitcher } from "@/components/session-switcher";
import { he } from "@/i18n/he";

export function AppHeader() {
  const path = usePathname();
  const router = useRouter();
  const atHome = path === "/";

  return (
    <header className="border-b border-zinc-200 bg-white px-4 py-3">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FloorLink href="/" icon="home" tone={atHome ? "dark" : "light"}>
            {he.home}
          </FloorLink>
          {!atHome && (
            <FloorButton icon="back" tone="light" onClick={() => router.back()}>
              {he.back}
            </FloorButton>
          )}
        </div>
        <SessionSwitcher />
      </div>
    </header>
  );
}

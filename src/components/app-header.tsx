"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FloorButton, FloorLink } from "@/components/floor-button";
import { useSession } from "@/components/session-context";
import { roleLabel } from "@/domain/access";
import { he } from "@/i18n/he";

export function AppHeader() {
  const path = usePathname();
  const router = useRouter();
  const { user } = useSession();
  const atHome = path === "/";
  const roleText = user?.roles.map(roleLabel).join(" · ") ?? "";

  return (
    <header className="border-b border-zinc-200 bg-white px-4 py-3">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="phone-stack header-actions grid w-full gap-3 sm:flex sm:w-auto">
          <FloorLink href="/" icon="home">
            {he.home}
          </FloorLink>
          {!atHome && (
            <FloorButton icon="back" onClick={() => router.back()}>
              {he.back}
            </FloorButton>
          )}
        </div>
        <Link href="/login" className="header-user">
          <span className="text-center text-sm font-bold text-blue-800">
            {he.login.switchUser}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-lg font-bold text-zinc-900">
              {user?.name}
            </span>
            <span className="block truncate text-sm font-medium text-zinc-500">
              {roleText}
            </span>
          </span>
        </Link>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { useSession } from "@/components/session-context";
import { canAccess } from "@/domain/access";
import { roleLabel } from "@/domain/access";
import { he } from "@/i18n/he";
import { crumbFor, NAV_ITEMS, scannerLabelFor } from "@/lib/nav";

export function AppHeader({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { user } = useSession();
  const roles = user?.roles ?? [];
  const roleText = user?.roles.map(roleLabel).join(" · ") ?? "";
  const visible = NAV_ITEMS.filter(
    (item) => item.screen === "home" || canAccess(roles, item.screen),
  );
  const crumb = crumbFor(path);
  const groups = [
    { id: "work", label: he.nav.section, items: visible.filter((item) => item.group === "work") },
    { id: "inventory", label: he.nav.inventory, items: visible.filter((item) => item.group === "inventory") },
    { id: "more", label: he.nav.more, items: visible.filter((item) => item.group === "more") },
  ].filter((group) => group.items.length > 0);

  return (
    <>
      <aside className="station-sidebar">
        <div className="mb-4 flex items-center gap-3 px-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-tile)]">
            <Icon name="box" size={22} />
          </span>
          <div>
            <div className="text-[22px] font-bold leading-7">PlaySmart</div>
            <div className="text-[11px] font-bold tracking-wide text-[var(--nav-text)]">
              {he.brandOs}
            </div>
          </div>
        </div>
        <div className="warehouse-chip mb-4">
          <span>{he.shell.warehouse}</span>
          <Icon name="pin" size={14} />
        </div>
        <nav className="flex flex-1 flex-col gap-4 overflow-auto">
          {groups.map((group) => (
            <div key={group.id} className="flex flex-col gap-1">
              <p className="px-3 text-[11px] font-bold text-[var(--nav-text)]">{group.label}</p>
              {group.items.map((item) => {
                const current =
                  item.href === "/"
                    ? path === "/"
                    : path === item.href || path.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="nav-link"
                    aria-current={current ? "page" : undefined}
                  >
                    <Icon name={item.icon} size={20} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <Link href="/login" className="header-user mt-4">
          <Icon name="user" size={22} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">{user?.name}</span>
            <span className="block truncate text-xs text-[var(--nav-text)]">
              {roleText}
            </span>
          </span>
        </Link>
      </aside>

      <div className="app-main">
        <header className="handheld-header">
          <button
            type="button"
            className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--header-controls)]"
            onClick={() => (path === "/" ? router.push("/") : router.back())}
            aria-label={he.back}
          >
            <Icon name="back" size={18} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-lg font-bold">{crumb}</div>
            <div className="truncate text-xs text-[var(--header-icons)]">
              {he.shell.warehouse} · {he.shell.shift}
            </div>
          </div>
          <span className="scanner-chip">
            <Icon name="scan" size={14} />
            {scannerLabelFor(path)}
          </span>
        </header>

        <div className="station-topbar">
          <p className="text-sm text-[var(--text-muted)]">
            {he.shell.warehouse} / {crumb}
          </p>
          <span className="system-chip">{he.shell.systemActive}</span>
        </div>
        {children}
      </div>
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { useSession } from "@/components/session-context";
import { Badge } from "@/components/ui";
import { ViewAsBar, ViewAsPicker } from "@/components/view-as";
import { canAccess, isReadOnly, roleLabel } from "@/domain/access";
import { he } from "@/i18n/he";
import { crumbFor, HOME_NAV, NAV_ITEMS, scannerLabelFor } from "@/lib/nav";
import { applyTheme, readThemePreference, writeThemePreference, type ThemePreference } from "@/lib/theme";

function pathMatches(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

const SIDEBAR_KEY = "playsmart.sidebar";
const SIDEBAR_EVENT = "playsmart-sidebar";

function sidebarOpenSnapshot() {
  const stored = window.localStorage.getItem(SIDEBAR_KEY);
  if (stored === "closed") return false;
  if (stored === "open") return true;
  return window.innerWidth >= 900;
}

function subscribeSidebar(onStoreChange: () => void) {
  window.addEventListener(SIDEBAR_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(SIDEBAR_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function AppHeader({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { user, signOut } = useSession();
  const roles = user?.roles ?? [];
  const roleText = user?.roles.map(roleLabel).join(" · ") ?? "";
  const visible = NAV_ITEMS.filter(
    (item) => item.screen === "home" || canAccess(roles, item.screen),
  );
  const crumb = crumbFor(path);
  const home = visible.find((item) => item.href === "/") ?? HOME_NAV;
  const folderItems = visible.filter((item) => item.href !== "/");
  const groups = [
    { id: "work", label: he.nav.section, items: folderItems.filter((item) => item.group === "work") },
    { id: "inventory", label: he.nav.inventory, items: folderItems.filter((item) => item.group === "inventory") },
    { id: "more", label: he.nav.more, items: folderItems.filter((item) => item.group === "more") },
  ].filter((group) => group.items.length > 0);
  const grouped = folderItems.length > 8;
  const [folderChoice, setFolderChoice] = useState<Record<string, boolean>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const sidebarOpen = useSyncExternalStore(subscribeSidebar, sidebarOpenSnapshot, () => true);
  const menuRef = useRef<HTMLDivElement>(null);

  function folderOpen(group: { id: string; items: typeof folderItems }) {
    if (folderChoice[group.id] !== undefined) return folderChoice[group.id];
    if (group.items.some((item) => pathMatches(path, item.href))) return true;
    return group.id === "work";
  }

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  function setSidebar(open: boolean) {
    window.localStorage.setItem(SIDEBAR_KEY, open ? "open" : "closed");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  }

  function toggleSidebar() {
    setSidebar(!sidebarOpen);
  }

  function closeMobileSidebar() {
    if (window.innerWidth < 900) setSidebar(false);
  }

  async function logout() {
    setMenuOpen(false);
    await signOut();
    router.replace("/login");
  }

  function renderItem(item: (typeof folderItems)[number]) {
    const current = pathMatches(path, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        className="nav-link"
        aria-current={current ? "page" : undefined}
        onClick={closeMobileSidebar}
      >
        <Icon name={item.icon} size={20} />
        {item.label}
      </Link>
    );
  }

  return (
    <div className={`app-shell ${sidebarOpen ? "" : "sidebar-closed"}`}>
      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label={he.nav.closeMenu}
          onClick={() => setSidebar(false)}
        />
      ) : null}
      <aside className="station-sidebar">
        <Link href="/" className="mb-4 flex items-center gap-3 px-2" aria-label={he.home}>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-tile)]">
            <Icon name="box" size={22} />
          </span>
          <div>
            <div className="text-[22px] font-bold leading-7">PlaySmart</div>
            <div className="text-[11px] font-bold tracking-wide text-[var(--nav-text)]">
              {he.brandOs}
            </div>
          </div>
        </Link>
        <div className="warehouse-chip mb-4">
          <span>{he.shell.warehouse}</span>
          <Icon name="pin" size={14} />
        </div>
        <nav className="flex flex-1 flex-col gap-4 overflow-auto">
          <Link
            href={home.href}
            className="nav-link"
            aria-current={path === "/" ? "page" : undefined}
            onClick={closeMobileSidebar}
          >
            <Icon name={home.icon} size={20} />
            {home.label}
          </Link>
          {grouped
            ? groups.map((group) => {
                const open = folderOpen(group);
                return (
                  <div key={group.id} className="flex flex-col gap-1">
                    <button
                      type="button"
                      className="nav-folder"
                      aria-expanded={open}
                      aria-label={open ? he.nav.closeFolder : he.nav.openFolder}
                      onClick={() =>
                        setFolderChoice((current) => ({ ...current, [group.id]: !open }))
                      }
                    >
                      <span>{group.label}</span>
                      <Icon name={open ? "up" : "down"} size={16} />
                    </button>
                    {open && group.items.map(renderItem)}
                  </div>
                );
              })
            : folderItems.map(renderItem)}
        </nav>
        <div className="relative mt-4" ref={menuRef}>
          {menuOpen && (
            <div className="user-menu" role="menu" aria-label={he.userMenu.title}>
              {(["light", "dark", "system"] as ThemePreference[]).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    writeThemePreference(theme);
                    applyTheme(theme);
                    setMenuOpen(false);
                  }}
                >
                  {theme === "light"
                    ? he.userMenu.themeLight
                    : theme === "dark"
                      ? he.userMenu.themeDark
                      : he.userMenu.themeSystem}
                  {readThemePreference() === theme ? " ·" : ""}
                </button>
              ))}
              <ViewAsPicker />
              <Link href="/account" role="menuitem" onClick={() => setMenuOpen(false)}>
                <Icon name="key" size={18} />
                {he.userMenu.account}
              </Link>
              {canAccess(roles, "settings") && (
                <Link href="/settings" role="menuitem" onClick={() => setMenuOpen(false)}>
                  <Icon name="settings" size={18} />
                  {he.userMenu.systemSettings}
                </Link>
              )}
              <button type="button" role="menuitem" onClick={() => void logout()}>
                <Icon name="cancel" size={18} />
                {he.userMenu.logout}
              </button>
            </div>
          )}
          <button
            type="button"
            className="header-user"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name="user" size={22} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{user?.name}</span>
              <span className="block truncate text-xs text-[var(--nav-text)]">
                {roleText}
              </span>
            </span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="handheld-header">
          <button
            type="button"
            className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--header-controls)]"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? he.nav.closeMenu : he.nav.openMenu}
          >
            <Icon name="menu" size={20} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-lg font-bold">{crumb}</div>
            <div className="truncate text-xs text-[var(--header-icons)]">
              {isReadOnly(roles) ? he.access.readOnly : he.shell.warehouse} · {scannerLabelFor(path)}
            </div>
          </div>
          <button
            type="button"
            className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--header-controls)]"
            onClick={() => (path === "/" ? router.push("/") : router.back())}
            aria-label={he.back}
          >
            <Icon name="back" size={18} />
          </button>
        </header>

        <div className="station-topbar">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="sidebar-toggle"
              onClick={toggleSidebar}
              aria-label={sidebarOpen ? he.nav.closeMenu : he.nav.openMenu}
            >
              <Icon name="menu" size={18} />
            </button>
            <p className="text-sm text-[var(--text-muted)]">
              {he.shell.warehouse} / {crumb}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isReadOnly(roles) && <Badge tone="warning">{he.access.readOnly}</Badge>}
            <span className="system-chip">{he.shell.systemActive}</span>
          </div>
        </div>
        <ViewAsBar />
        {children}
      </div>
    </div>
  );
}

"use client";

import { FloorLink } from "@/components/floor-button";
import type { IconName } from "@/components/icons";
import { useSession } from "@/components/session-context";
import { WaitingNotice } from "@/components/waiting-notice";
import { canAccess, type Screen } from "@/domain/access";
import { he } from "@/i18n/he";

const links: Array<{
  href: string;
  screen: Screen;
  label: string;
  en: string;
  icon: IconName;
}> = [
  { href: "/pick", screen: "pick", label: he.nav.pick, en: "Pick queue", icon: "pick" },
  { href: "/pack", screen: "pack", label: he.nav.pack, en: "Pack station", icon: "pack" },
  { href: "/handover", screen: "handover", label: he.nav.handover, en: "Carrier handover", icon: "handover" },
  { href: "/orders", screen: "orders", label: he.nav.orders, en: "Coupon and price list", icon: "orders" },
  { href: "/stock", screen: "stock", label: he.nav.stock, en: "Stock / ledger", icon: "stock" },
  { href: "/ops", screen: "ops", label: he.nav.ops, en: "Ops dashboard", icon: "ops" },
  { href: "/audit", screen: "audit", label: he.nav.audit, en: "Audit trail", icon: "audit" },
  { href: "/desk", screen: "orders", label: "שולחן הזמנות", en: "Order desk", icon: "orders" },
  { href: "/users", screen: "users", label: "משתמשים", en: "Users", icon: "user" },
  { href: "/products", screen: "products", label: "מוצרים", en: "Products", icon: "stock" },
  { href: "/receiving", screen: "receiving", label: "קבלה", en: "Receiving", icon: "stock" },
  { href: "/locations", screen: "locations", label: "מיקומים", en: "Locations", icon: "stock" },
  { href: "/returns", screen: "returns", label: "החזרות", en: "Returns", icon: "orders" },
  { href: "/counts", screen: "counts", label: "ספירה", en: "Cycle count", icon: "stock" },
  { href: "/policies", screen: "policies", label: "מדיניות", en: "Policies", icon: "ops" },
  { href: "/promotions", screen: "promotions", label: "מבצעים", en: "Promotions", icon: "marketing" },
  { href: "/reports", screen: "reports", label: "דוחות", en: "Reports", icon: "ops" },
  { href: "/notices", screen: "notices", label: "התראות", en: "Notices", icon: "alert" },
  { href: "/history", screen: "history", label: "היסטוריה", en: "Item history", icon: "stock" },
  { href: "/settings", screen: "settings", label: "הגדרות", en: "Settings", icon: "ops" },
];

export default function HomePage() {
  const { user, ready } = useSession();
  const roles = user?.roles ?? [];
  const visible = links.filter((link) => canAccess(roles, link.screen));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="space-y-2">
        <p className="text-sm text-zinc-500">{he.brandSub}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          {he.brand}
        </h1>
        <p className="max-w-xl text-zinc-600">
          הזמנה → הקצאה → ליקוט → אריזה → תווית → מסירה · נתונים מדומים בעברית.
        </p>
      </header>

      {!ready && <WaitingNotice />}

      {ready && (
        <nav className="grid gap-4 sm:grid-cols-2">
          {visible.map((link) => (
            <FloorLink
              key={link.href}
              href={link.href}
              icon={link.icon}
              iconSize={56}
              className="min-h-32 w-full"
            >
              <span className="block text-right">
                <span className="block">{link.label}</span>
                <span className="block text-base font-medium opacity-80">{link.en}</span>
              </span>
            </FloorLink>
          ))}
        </nav>
      )}
    </main>
  );
}

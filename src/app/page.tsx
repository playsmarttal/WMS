import { FloorLink } from "@/components/floor-button";
import type { IconName } from "@/components/icons";
import { he } from "@/i18n/he";

const links: Array<{ href: string; label: string; en: string; icon: IconName }> = [
  { href: "/pick", label: he.nav.pick, en: "Pick queue", icon: "pick" },
  { href: "/pack", label: he.nav.pack, en: "Pack station", icon: "pack" },
  { href: "/handover", label: he.nav.handover, en: "Carrier handover", icon: "handover" },
  { href: "/orders", label: he.nav.orders, en: "Simulated order entry", icon: "orders" },
  { href: "/stock", label: he.nav.stock, en: "Stock / ledger", icon: "stock" },
  { href: "/ops", label: he.nav.ops, en: "Ops dashboard", icon: "ops" },
  { href: "/audit", label: he.nav.audit, en: "Audit trail", icon: "audit" },
  { href: "/assumptions", label: he.nav.assumptions, en: "Assumptions register", icon: "assumptions" },
];

export default function HomePage() {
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

      <nav className="grid gap-4 sm:grid-cols-2">
        {links.map((link) => (
          <FloorLink
            key={link.href}
            href={link.href}
            icon={link.icon}
            iconSize={56}
            className="min-h-32 w-full justify-between"
          >
            <span className="flex flex-col items-end gap-1">
              <span>{link.label}</span>
              <span className="text-base font-medium text-zinc-500">{link.en}</span>
            </span>
          </FloorLink>
        ))}
      </nav>
    </main>
  );
}

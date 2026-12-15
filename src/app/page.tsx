import Link from "next/link";
import { he } from "@/i18n/he";

const links = [
  { href: "/pick", label: he.nav.pick, en: "Pick queue" },
  { href: "/pack", label: he.nav.pack, en: "Pack station" },
  { href: "/handover", label: he.nav.handover, en: "Carrier handover" },
  { href: "/orders", label: he.nav.orders, en: "Simulated order entry" },
  { href: "/stock", label: he.nav.stock, en: "Stock / ledger" },
  { href: "/ops", label: he.nav.ops, en: "Ops dashboard" },
  { href: "/audit", label: he.nav.audit, en: "Audit trail" },
  { href: "/assumptions", label: he.nav.assumptions, en: "Assumptions register" },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="space-y-2">
        <p className="text-sm text-zinc-500">{he.brandSub}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          {he.brand}
        </h1>
        <p className="max-w-xl text-zinc-600">
          הזמנה → הקצאה → ליקוט → אריזה → תווית → מסירה · נתונים מדומים בעברית.
        </p>
      </header>

      <nav className="grid gap-3 sm:grid-cols-2">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-5 text-right shadow-sm transition hover:border-zinc-400"
          >
            <div className="text-lg font-medium text-zinc-900">{link.label}</div>
            <div className="text-sm text-zinc-500">{link.en}</div>
          </Link>
        ))}
      </nav>
    </main>
  );
}

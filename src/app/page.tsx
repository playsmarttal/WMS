import Link from "next/link";

const links = [
  { href: "/pick", label: "תור ליקוט", en: "Pick queue" },
  { href: "/pack", label: "עמדת אריזה", en: "Pack station" },
  { href: "/ops", label: "לוח בקרה", en: "Ops dashboard" },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="space-y-2">
        <p className="text-sm text-zinc-500">PlaySmart WMS · PoC</p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          מחסן
        </h1>
        <p className="max-w-xl text-zinc-600">
          פרוסת התחלתית: הזמנה, הקצאה, ליקוט, אריזה ותווית — עם נתונים מדומים
          בעברית.
        </p>
      </header>

      <nav className="grid gap-3 sm:grid-cols-3">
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

import Link from "next/link";
import { he } from "@/i18n/he";

const ASSUMPTIONS: Array<{ id: string; text: string }> = [
  {
    id: "A1",
    text: "PoC Acceptance (doc §PoC Acceptance) is the Phase‑1 done bar; full Storman parity is later phases.",
  },
  {
    id: "A2",
    text: "Integrations (website/Bug/Mirakl/carriers/email) are simulated adapters only.",
  },
  {
    id: "A3",
    text: "ORD-11: allocate reserves stock; shortage → on_hold with shortages listed.",
  },
  {
    id: "A4",
    text: "Short pick (PCK-6): mark line short → pick can complete; order goes on_hold (not to pack) until ops resolves.",
  },
  {
    id: "A5",
    text: "Cancel during pick releases allocations, restocks scanned qty via adjustment, order → cancelled.",
  },
  {
    id: "A6",
    text: "Gift stock checked at order create/allocate and again at pick start (PRM-17). Full gift-rule engine is post-PoC.",
  },
  {
    id: "A7",
    text: "Pack suggests smallest seeded box by volume (PAK-9); packer may ignore.",
  },
  {
    id: "A8",
    text: "Carrier API is stubbed; tracking PS-SIM-* and HTML label. Handover scans tracking → handed_to_carrier.",
  },
  {
    id: "A9",
    text: "Auth is not wired; actions attributed to seeded user רוחם (R6 PoC stand-in). Supabase Auth is next.",
  },
  {
    id: "A10",
    text: "Open doc questions (gift OOS ship-without, commission base, multi-parcel, lot/serial, store delivery ORD-7) stay open — not implemented as production rules.",
  },
  {
    id: "A11",
    text: "Receiving, cycle count, returns, purchasing, influencer commissions = post-PoC modules (doc Delivery Phases 3+).",
  },
  {
    id: "A12",
    text: "Current stock = ledger (+to −from); reserved allocations reduce availability.",
  },
  {
    id: "A13",
    text: "IndexedDB caches catalog (TTL) and a scan outbox for flaky Wi‑Fi; clientScanId keeps replay idempotent. Queue/task/stock stay server-authoritative. Last basket uses localStorage.",
  },
];

export default function AssumptionsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{he.nav.assumptions}</h1>
          <p className="mt-1 text-zinc-600">
            רשימת הנחות לאישור בעלי עניין (PoC Acceptance).
          </p>
        </div>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          {he.home}
        </Link>
      </div>

      <ol className="mt-8 space-y-4">
        {ASSUMPTIONS.map((a) => (
          <li
            key={a.id}
            className="rounded-xl border border-zinc-200 bg-white p-4 text-right shadow-sm"
          >
            <div className="text-sm font-semibold text-zinc-500">{a.id}</div>
            <div className="mt-1 text-zinc-800">{a.text}</div>
          </li>
        ))}
      </ol>
    </main>
  );
}

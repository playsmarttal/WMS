import Link from "next/link";
import { he } from "@/i18n/he";

const ASSUMPTIONS: Array<{
  id: string;
  owner: string;
  status: "open" | "confirmed" | "corrected";
  question: string;
  text: string;
}> = [
  {
    id: "A1",
    owner: "Tal",
    status: "open",
    question: "QA1",
    text: "The warehouse system is the stock and location master for the PoC. Catalog and price ownership stays on QA1.",
  },
  {
    id: "A2",
    owner: "Tal",
    status: "open",
    question: "QA7",
    text: "The PoC channel is a simulated website adapter. Re-sending the same external order id returns the original order.",
  },
  {
    id: "A3",
    owner: "Ofir",
    status: "corrected",
    question: "QA4",
    text: "If every line can be reserved, the order goes to waiting for picking. If not, it goes to awaiting stock and nothing is reserved.",
  },
  {
    id: "A4",
    owner: "Ofir",
    status: "open",
    question: "QA5",
    text: "When two orders want the last units, same-day wins, then the earlier order. The other stays awaiting stock.",
  },
  {
    id: "A5",
    owner: "Ofir",
    status: "open",
    question: "QA6",
    text: "A short pick records the scanned quantity as found, then the order goes to on hold for operations. It does not go to packing.",
  },
  {
    id: "A6",
    owner: "Tal",
    status: "open",
    question: "QA8",
    text: "The carrier is simulated (PS-SIM tracking and an HTML label). A failed call leaves the order in packing.",
  },
  {
    id: "A7",
    owner: "Tal",
    status: "open",
    question: "QA9",
    text: "Synthetic Hebrew data only. No production customer data on the free host.",
  },
  {
    id: "A8",
    owner: "Ofir",
    status: "open",
    question: "QB1",
    text: "Cancel during pick releases the reservation and restocks scanned units. Cancel after handover is out of the PoC.",
  },
  {
    id: "A9",
    owner: "Tal",
    status: "open",
    question: "QA12",
    text: "Login is a cookie session switcher. Failed logins are audited. Supabase Auth waits until after the go/no-go.",
  },
  {
    id: "A10",
    owner: "Ofir",
    status: "open",
    question: "QB2",
    text: "One parcel per order in the PoC. Multi-parcel stays an open question.",
  },
  {
    id: "A11",
    owner: "Tal",
    status: "open",
    question: "QA10",
    text: "Receiving, returns, cycle count, purchasing, and influencer commissions are later phases.",
  },
  {
    id: "A12",
    owner: "Ofir",
    status: "open",
    question: "QA11",
    text: "On-hand stock is the append-only ledger. Reservations reduce what can be promised. The database rejects updates and deletes of ledger rows.",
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
            <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
              <span className="font-semibold">{a.id}</span>
              <span>{a.question}</span>
              <span>{a.owner}</span>
              <span>{a.status}</span>
            </div>
            <div className="mt-1 text-zinc-800">{a.text}</div>
          </li>
        ))}
      </ol>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";

type Event = {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  detail: string | null;
  createdAt: string;
  userName: string | null;
};

export default function AuditPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/audit")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Failed");
        setEvents(d.events);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{he.audit.title}</h1>
          <p className="mt-1 text-zinc-600">{he.audit.subtitle}</p>
        </div>
        <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-800">
          {he.home}
        </Link>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}

      {loading && <WaitingNotice />}

      <ul className="mt-6 space-y-2">
        {events.map((e) => (
          <li
            key={e.id}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-right text-sm"
          >
            <div className="font-medium">
              {e.action}
              {e.userName ? ` · ${e.userName}` : ""}
            </div>
            <div className="text-zinc-500">
              {new Date(e.createdAt).toLocaleString("he-IL")}
              {e.entityType ? ` · ${e.entityType}` : ""}
              {e.detail ? ` · ${e.detail}` : ""}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

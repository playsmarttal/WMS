"use client";

import { useEffect, useState } from "react";

type User = { id: string; name: string; email: string; roles: string[] };

const USER_ORDER = [
  "tal@playsmart.local",
  "shelly@playsmart.local",
  "ofir@playsmart.local",
  "or@playsmart.local",
  "rotem@playsmart.local",
  "ben@playsmart.local",
];

function userOrder(email: string) {
  const index = USER_ORDER.indexOf(email);
  return index === -1 ? USER_ORDER.length : index;
}

export function SessionSwitcher() {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    fetch("/api/session")
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user ?? null);
        setUsers(d.users ?? []);
      })
      .catch(() => undefined);
  }, []);

  async function switchTo(email: string) {
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (res.ok) setUser(data.user);
  }

  if (!users.length) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-zinc-600">
      <span className="hidden sm:inline">משתמש</span>
      <select
        className="min-h-14 rounded-xl border-2 border-zinc-300 bg-white px-3 text-base"
        value={user?.email ?? ""}
        onChange={(e) => void switchTo(e.target.value)}
      >
        {[...users]
          .sort(
            (a, b) =>
              userOrder(a.email) - userOrder(b.email) ||
              a.name.localeCompare(b.name, "he"),
          )
          .map((u) => (
            <option key={u.id} value={u.email}>
              {u.name}
            </option>
          ))}
      </select>
    </div>
  );
}

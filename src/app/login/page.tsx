"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FloorButton } from "@/components/floor-button";
import type { IconName } from "@/components/icons";
import type { Tone } from "@/components/floor-button";
import { useSession } from "@/components/session-context";
import { WaitingNotice } from "@/components/waiting-notice";
import { roleLabel } from "@/domain/access";
import { he } from "@/i18n/he";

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

function toneFor(roles: string[]): Tone {
  if (roles.includes("admin")) return "blue";
  if (roles.includes("ops")) return "indigo";
  if (roles.includes("sales")) return "cyan";
  if (roles.includes("marketing")) return "rose";
  if (roles.includes("picker")) return "orange";
  if (roles.includes("packer")) return "violet";
  return "slate";
}

function iconFor(roles: string[]): IconName {
  if (roles.includes("admin") || roles.includes("ops")) return "ops";
  if (roles.includes("sales")) return "orders";
  if (roles.includes("marketing")) return "stock";
  if (roles.includes("picker")) return "pick";
  if (roles.includes("packer")) return "pack";
  return "select";
}

export default function LoginPage() {
  const router = useRouter();
  const { user, users, ready, switchTo } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const people = [...users].sort(
    (a, b) => userOrder(a.email) - userOrder(b.email) || a.name.localeCompare(b.name, "he"),
  );

  async function signIn(email: string) {
    setBusy(email);
    try {
      const ok = await switchTo(email);
      // Move home only after the session write. switchTo must not refresh
      // first: that refresh is a navigation to this URL and can replace the push.
      if (ok) router.push("/");
    } finally {
      // Cache Components keeps this page mounted. Leaving busy set disables
      // every person the next time the page is shown.
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="space-y-2 text-right">
        <p className="text-sm text-zinc-500">{he.brandSub}</p>
        <h1 className="text-3xl font-semibold">{he.login.title}</h1>
        <p className="text-lg text-zinc-600">{he.login.subtitle}</p>
      </header>

      {!ready && <WaitingNotice />}

      <div className="phone-stack grid gap-3">
        {people.map((person) => (
          <FloorButton
            key={person.id}
            icon={iconFor(person.roles)}
            tone={toneFor(person.roles)}
            disabled={busy !== null}
            onClick={() => void signIn(person.email)}
          >
            <span className="block truncate">{person.name}</span>
            <span className="block truncate text-base font-medium opacity-80">
              {person.roles.map(roleLabel).join(" · ")}
              {user?.email === person.email ? ` · ${he.login.current}` : ""}
              {busy === person.email ? ` · ${he.common.waitingTitle}` : ""}
            </span>
          </FloorButton>
        ))}
      </div>
    </main>
  );
}

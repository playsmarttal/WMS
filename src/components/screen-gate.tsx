"use client";

import { useEffect, type ReactNode } from "react";
import { FloorLink } from "@/components/floor-button";
import { WaitingNotice } from "@/components/waiting-notice";
import { canAccess, roleLabel, SCREEN_ROLES, type Screen } from "@/domain/access";
import { he } from "@/i18n/he";
import { useSession } from "./session-context";
import { useFeedback } from "./ui-feedback";

const SCREEN_LABEL: Record<Screen, string> = {
  pick: he.nav.pick,
  pack: he.nav.pack,
  handover: he.nav.handover,
  orders: he.nav.orders,
  stock: he.nav.stock,
  ops: he.nav.ops,
  audit: he.nav.audit,
  users: "משתמשים",
  products: "מוצרים",
  receiving: "קבלה",
  locations: "מיקומים",
  returns: "החזרות",
  counts: "ספירה",
  policies: "מדיניות",
  promotions: "מבצעים",
  reports: "דוחות",
  notices: "התראות",
  history: "היסטוריית פריט",
  settings: "הגדרות",
};

export function ScreenGate({
  screen,
  children,
}: {
  screen: Screen;
  children: ReactNode;
}) {
  const { user, ready } = useSession();
  const roles = user?.roles ?? [];
  const allowed = canAccess(roles, screen);

  if (!ready) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
        <WaitingNotice />
      </main>
    );
  }

  if (!allowed) {
    return <Forbidden screen={screen} roles={roles} />;
  }

  return children;
}

const deniedToastKey = { current: "" };

function Forbidden({ screen, roles }: { screen: Screen; roles: string[] }) {
  const { toast } = useFeedback();
  const need = SCREEN_ROLES[screen].map(roleLabel).join(", ");
  const yours = roles.map(roleLabel).join(", ") || he.access.none;

  useEffect(() => {
    const key = `${screen}:${roles.join(",")}`;
    if (deniedToastKey.current === key) return;
    deniedToastKey.current = key;
    toast(he.access.deniedTitle, "error");
  }, [roles, screen, toast]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-6 py-10">
      <h1 className="text-3xl font-semibold text-red-800">{he.access.deniedTitle}</h1>
      <p className="text-lg text-zinc-700">{he.access.deniedBody}</p>
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-lg text-red-950">
        <p>
          <span className="font-semibold">{he.access.screen}: </span>
          {SCREEN_LABEL[screen]}
        </p>
        <p className="mt-2">
          <span className="font-semibold">{he.access.need}: </span>
          {need}
        </p>
        <p className="mt-2">
          <span className="font-semibold">{he.access.yours}: </span>
          {yours}
        </p>
      </div>
      <FloorLink href="/" icon="home" className="w-full">
        {he.home}
      </FloorLink>
    </main>
  );
}

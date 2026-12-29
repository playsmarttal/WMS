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
  orders: he.nav.desk,
  stock: he.nav.stock,
  ops: he.nav.ops,
  audit: he.nav.audit,
  users: he.nav.users,
  products: he.nav.products,
  receiving: he.nav.receiving,
  locations: he.nav.locations,
  returns: he.nav.returns,
  counts: he.nav.counts,
  policies: he.nav.policies,
  promotions: he.nav.promotions,
  reports: he.nav.reports,
  forecast: he.nav.forecast,
  notices: he.nav.notices,
  history: he.nav.history,
  settings: he.nav.settings,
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
      <main className="page">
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
    <main className="page max-w-xl">
      <h1 className="page-title text-[var(--danger)]">{he.access.deniedTitle}</h1>
      <p className="page-sub">{he.access.deniedBody}</p>
      <div className="banner banner-danger">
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

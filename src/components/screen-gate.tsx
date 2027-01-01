"use client";

import { useEffect, type ReactNode } from "react";
import { FloorLink } from "@/components/floor-button";
import { WaitingNotice } from "@/components/waiting-notice";
import { Badge } from "@/components/ui";
import { canAccess, roleLabels, SCREEN_ROLES, type Screen } from "@/domain/access";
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
  bi: he.nav.bi,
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
  const need = roleLabels(["admin", ...SCREEN_ROLES[screen]]);
  const yours = roleLabels(roles);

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
      <dl className="card card-pad denied-facts">
        <dt>{he.access.screen}</dt>
        <dd>{SCREEN_LABEL[screen]}</dd>
        <dt>{he.access.need}</dt>
        <dd>{need.map((name) => <Badge key={name}>{name}</Badge>)}</dd>
        <dt>{yours.length > 1 ? he.access.yoursMany : he.access.yours}</dt>
        <dd>{yours.length > 0 ? yours.map((name) => <Badge key={name} tone="info">{name}</Badge>) : he.access.none}</dd>
      </dl>
      <FloorLink href="/" icon="home" className="w-full">
        {he.home}
      </FloorLink>
    </main>
  );
}

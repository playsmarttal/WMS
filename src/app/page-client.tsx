"use client";

import Link from "next/link";
import { Icon } from "@/components/icons";
import { useSession } from "@/components/session-context";
import { Page, PageHeader } from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import { canAccess } from "@/domain/access";
import { he } from "@/i18n/he";
import { NAV_ITEMS } from "@/lib/nav";

export default function HomePage() {
  const { user, ready } = useSession();
  const roles = user?.roles ?? [];
  const visible = NAV_ITEMS.filter(
    (link) => link.screen !== "home" && canAccess(roles, link.screen),
  );

  return (
    <Page>
      <PageHeader title={he.home} subtitle={he.homeHint} />
      {!ready && <WaitingNotice />}
      {ready && (
        <nav className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((link) => (
            <Link key={link.href} href={link.href} className="card card-pad flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--info-soft)] text-[var(--info)]">
                <Icon name={link.icon} size={24} />
              </span>
              <span className="text-lg font-bold">{link.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </Page>
  );
}

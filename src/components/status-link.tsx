"use client";

import Link from "next/link";
import { useSession } from "@/components/session-context";
import { StatusBadge } from "@/components/ui";
import { canAccess, type Screen } from "@/domain/access";

const STATUS_SCREEN: Record<string, { screen: Screen; href: string }> = {
  new: { screen: "pick", href: "/pick" },
  waiting_for_picking: { screen: "pick", href: "/pick" },
  in_picking: { screen: "pick", href: "/pick" },
  waiting_for_packing: { screen: "pack", href: "/pack" },
  in_packing: { screen: "pack", href: "/pack" },
  labeled: { screen: "handover", href: "/handover" },
  on_hold: { screen: "ops", href: "/ops" },
  awaiting_stock: { screen: "ops", href: "/ops" },
};

/** An order's status, linked to the screen where it is handled. Plain when there is none, or it is closed to this person. */
export function StatusLink({ status }: { status: string }) {
  const { user } = useSession();
  const target = STATUS_SCREEN[status];
  if (!target || !canAccess(user?.roles ?? [], target.screen)) return <StatusBadge value={status} />;
  return (
    // The row behind it opens the order, so the click must stop here.
    <Link href={target.href} className="status-link" onClick={(event) => event.stopPropagation()}>
      <StatusBadge value={status} />
    </Link>
  );
}

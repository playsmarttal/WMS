"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "@/components/session-context";
import { canAccess } from "@/domain/access";

/** Opens the notifications card in settings. Hidden from people who cannot open settings. */
export function EditRecipientsLink({ className, children }: { className?: string; children: ReactNode }) {
  const { user } = useSession();
  if (!user || !canAccess(user.roles, "settings")) return null;
  return (
    <Link href="/settings#notifications" className={className}>
      {children}
    </Link>
  );
}

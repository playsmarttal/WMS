"use client";

import { useState } from "react";
import { useSession } from "@/components/session-context";
import { Button, Select } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { ASSIGNABLE_ROLES, roleLabel } from "@/domain/access";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

function useViewAs() {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  async function view(role: string | null) {
    setBusy(true);
    try {
      const res = await fetch("/api/session/view-as", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? he.common.error);
      // A full load, so nothing fetched with the other rights stays on screen.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch (error) {
      setBusy(false);
      toast(humanError(error instanceof Error ? error.message : he.common.error), "error");
    }
  }
  return { busy, view };
}

/** In the user menu, for admins only. */
export function ViewAsPicker() {
  const { user } = useSession();
  const { busy, view } = useViewAs();
  if (!user?.roles.includes("admin")) return null;
  return (
    <label className="grid gap-1 px-3 py-2 text-sm">
      <span>{he.viewAs.label}</span>
      <Select value="" disabled={busy} onChange={(event) => void view(event.target.value)}>
        <option value="">{he.viewAs.choose}</option>
        {ASSIGNABLE_ROLES.filter((role) => role !== "admin").map((role) => (
          <option key={role} value={role}>
            {roleLabel(role)}
          </option>
        ))}
      </Select>
    </label>
  );
}

/** Stays on every screen until the admin goes back. */
export function ViewAsBar() {
  const { user } = useSession();
  const { busy, view } = useViewAs();
  if (!user?.viewingAs) return null;
  return (
    <div role="status" className="view-as-bar">
      <span>
        <strong>{he.viewAs.now.replace("{role}", roleLabel(user.viewingAs))}</strong> {he.viewAs.note}
      </span>
      <Button tone="secondary" disabled={busy} onClick={() => void view(null)}>
        {he.viewAs.back}
      </Button>
    </div>
  );
}

import { createHash } from "node:crypto";
import { ASSIGNABLE_ROLES } from "@/domain/access";

export const VIEW_AS_COOKIE = "wms_view_as";

export type ViewedRole = Exclude<(typeof ASSIGNABLE_ROLES)[number], "admin">;

/** Every role an admin can look through. Admin itself is the way back, not a choice. */
export const VIEWED_ROLES = ASSIGNABLE_ROLES.filter((role): role is ViewedRole => role !== "admin");

const sessionMark = (session: string) => createHash("sha256").update(session).digest("hex").slice(0, 32);

/** Belongs to one sign-in, so a new sign-in always starts with the person's own roles. */
export function viewAsValue(session: string, role: ViewedRole): string {
  return `${sessionMark(session)}.${role}`;
}

/**
 * Leaves an admin with one role only, on the server. It can only take rights
 * away: the cookie is ignored for anyone who is not an admin.
 */
export function viewedUser<T extends { roles: string[] }>(
  user: T,
  session: string | undefined,
  cookie: string | undefined,
): T & { viewingAs?: string } {
  if (!session || !cookie || !user.roles.includes("admin")) return user;
  const role = VIEWED_ROLES.find((item) => cookie === viewAsValue(session, item));
  return role ? { ...user, roles: [role], viewingAs: role } : user;
}

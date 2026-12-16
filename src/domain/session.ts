import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { roles, userRoles, users } from "@/db/schema";
import { deniedText } from "@/domain/access";
import { allowHeaderAuth } from "@/lib/security";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  roles: string[];
};

const COOKIE = "wms_user_email";

export async function listActiveUsers(): Promise<SessionUser[]> {
  const db = getDb();
  const all = await db.select().from(users).where(eq(users.active, true));
  const result: SessionUser[] = [];
  for (const u of all) {
    const rs = await db
      .select({ name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, u.id));
    result.push({
      id: u.id,
      name: u.name,
      email: u.email,
      roles: rs.map((r) => r.name),
    });
  }
  return result;
}

export async function resolveUser(email?: string | null): Promise<SessionUser> {
  const db = getDb();
  const target = (email ?? "").trim() || "rotem@playsmart.local";
  const [u] = await db
    .select()
    .from(users)
    .where(eq(users.email, target))
    .limit(1);
  if (!u || !u.active) throw new Error(`User not found: ${target}`);
  const rs = await db
    .select({ name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, u.id));
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    roles: rs.map((r) => r.name),
  };
}

export class NotSignedInError extends Error {
  constructor() {
    super("צריך להתחבר");
    this.name = "NotSignedInError";
  }
}

/** Cookie session, or the test header. Missing cookie means signed out. */
export async function sessionFromRequest(req: Request): Promise<SessionUser | null> {
  const header = req.headers.get("x-wms-user-email");
  if (header) {
    if (!allowHeaderAuth()) {
      throw new Error("Header auth disabled");
    }
    return resolveUser(header);
  }
  try {
    const jar = await cookies();
    const email = jar.get(COOKIE)?.value?.trim();
    if (!email) return null;
    return await resolveUser(email);
  } catch {
    return null;
  }
}

/** Read PoC session from cookie; header only when explicitly allowed. */
export async function userFromRequest(req: Request): Promise<SessionUser> {
  const user = await sessionFromRequest(req);
  if (!user) throw new NotSignedInError();
  return user;
}

export function requireRole(user: SessionUser, allowed: string[]) {
  if (user.roles.includes("admin")) return;
  if (user.roles.some((r) => allowed.includes(r))) return;
  const error = new Error(deniedText(allowed, user.roles));
  error.name = "RoleDeniedError";
  throw error;
}

export { COOKIE as SESSION_COOKIE };

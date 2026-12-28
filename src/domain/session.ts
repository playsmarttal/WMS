import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { roles, userRoles, users } from "@/db/schema";
import { deniedText } from "@/domain/access";
import { readSessionEmail } from "@/domain/session-cookie";
import { allowHeaderAuth } from "@/lib/security";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  roles: string[];
};

const COOKIE = "wms_user_email";

type RoleRow = {
  id: string;
  name: string;
  email: string;
  role: string | null;
};

/** Fold one joined user/role result into people. One database row per role. */
export function groupUserRoles(rows: RoleRow[]): SessionUser[] {
  const byId = new Map<string, SessionUser>();
  for (const row of rows) {
    let person = byId.get(row.id);
    if (!person) {
      person = { id: row.id, name: row.name, email: row.email, roles: [] };
      byId.set(row.id, person);
    }
    if (row.role && !person.roles.includes(row.role)) person.roles.push(row.role);
  }
  for (const person of byId.values()) person.roles.sort();
  return [...byId.values()];
}

function userRoleQuery(email?: string) {
  const db = getDb();
  const conditions = [eq(users.active, true)];
  if (email) conditions.push(eq(users.email, email));
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: roles.name,
    })
    .from(users)
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(...conditions));
}

export async function listActiveUsers(): Promise<SessionUser[]> {
  return groupUserRoles(await userRoleQuery());
}

export async function resolveUser(email?: string | null): Promise<SessionUser> {
  const target = (email ?? "").trim();
  if (!target) throw new Error("User not found: no email");
  const [person] = groupUserRoles(await userRoleQuery(target));
  if (!person) throw new Error(`User not found: ${target}`);
  return person;
}

/** Everyone, plus the signed-in person, from a single query. */
export async function loadSessionView(req: Request): Promise<{
  user: SessionUser | null;
  users: SessionUser[];
}> {
  const email = await requestEmail(req);
  const directory = await listActiveUsers();
  const user = email ? (directory.find((person) => person.email === email) ?? null) : null;
  return { user, users: directory };
}

async function requestEmail(req: Request): Promise<string | null> {
  const header = req.headers.get("x-wms-user-email");
  if (header) {
    if (!allowHeaderAuth()) throw new Error("Header auth disabled");
    return header.trim();
  }
  try {
    const jar = await cookies();
    return readSessionEmail(jar.get(COOKIE)?.value);
  } catch {
    return null;
  }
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
    const email = await readSessionEmail(jar.get(COOKIE)?.value);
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
  const held = new Set(user.roles);
  if (held.has("operations")) held.add("ops");
  if (held.has("ops")) held.add("operations");
  if ([...held].some((role) => allowed.includes(role))) return;
  const error = new Error(deniedText(allowed, user.roles));
  error.name = "RoleDeniedError";
  throw error;
}

export { COOKIE as SESSION_COOKIE };

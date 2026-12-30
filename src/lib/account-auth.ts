import { sessionCookie, sessionFromRequest, type SessionUser } from "@/domain/session";
import { readSessionStart } from "@/domain/session-cookie";
import { SIGN_IN_AGAIN, SignInError } from "@/domain/sign-in";

const RECENT_MS = 15 * 60_000;

export type Account = { user: SessionUser; recent: boolean };

/** The signed-in person, of any role, and whether they signed in within 15 minutes. */
export async function withAccount(req: Request): Promise<Account> {
  const user = await sessionFromRequest(req);
  if (!user) throw new SignInError("צריך להתחבר", 401);
  const start = await readSessionStart(await sessionCookie());
  return { user, recent: start !== null && Date.now() - start < RECENT_MS };
}

/** A phone left open must not be enough to add a new way in. */
export function requireRecent(account: Account) {
  if (!account.recent) throw new SignInError(SIGN_IN_AGAIN, 403);
}

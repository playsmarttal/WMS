import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { passkeyChallenges, passkeys, users } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { resolveUser, type SessionUser } from "@/domain/session";
import { requireMethod, SignInError } from "@/domain/sign-in";

const CHALLENGE_MS = 5 * 60_000;
const MAX_DEVICES = 10;
const REFUSED = "הכניסה עם טביעת אצבע לא הצליחה. נסו שוב, או היכנסו בדרך אחרת.";

const rpId = (origin: string) => new URL(origin).hostname;

async function saveChallenge(challenge: string, userId: string | null) {
  const db = getDb();
  await db.delete(passkeyChallenges).where(lt(passkeyChallenges.expiresAt, new Date()));
  await db
    .insert(passkeyChallenges)
    .values({ challenge, userId, expiresAt: new Date(Date.now() + CHALLENGE_MS) });
}

/** True once for each challenge, and only for the person it was made for. */
async function spendChallenge(challenge: string, userId: string | null) {
  const used = await getDb()
    .delete(passkeyChallenges)
    .where(
      and(
        eq(passkeyChallenges.challenge, challenge),
        gt(passkeyChallenges.expiresAt, new Date()),
        userId ? eq(passkeyChallenges.userId, userId) : isNull(passkeyChallenges.userId),
      ),
    )
    .returning({ challenge: passkeyChallenges.challenge });
  return used.length === 1;
}

const transportsOf = (value: string) => (value ? value.split(",") : []);

export async function passkeyRegistration(user: SessionUser, origin: string) {
  await requireMethod("passkey");
  const existing = await getDb().select().from(passkeys).where(eq(passkeys.userId, user.id));
  if (existing.length >= MAX_DEVICES) throw new SignInError(`אפשר לשמור עד ${MAX_DEVICES} מכשירים`);
  const options = await generateRegistrationOptions({
    rpName: "PlaySmart WMS",
    rpID: rpId(origin),
    userID: new TextEncoder().encode(user.id),
    userName: user.email,
    userDisplayName: user.name,
    attestationType: "none",
    excludeCredentials: existing.map((row) => ({ id: row.id, transports: transportsOf(row.transports) })),
    // The device must check the person, and must be able to sign in without a typed name.
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await saveChallenge(options.challenge, user.id);
  return options;
}

export async function addPasskey(
  user: SessionUser,
  origin: string,
  response: RegistrationResponseJSON,
  name: string,
) {
  await requireMethod("passkey");
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: (challenge) => spendChallenge(challenge, user.id),
    expectedOrigin: origin,
    expectedRPID: rpId(origin),
    requireUserVerification: true,
  }).catch((error: unknown) => {
    console.error("passkey was not added", error instanceof Error ? error.message : error);
    return null;
  });
  if (!result?.verified) throw new SignInError("המכשיר לא נוסף. נסו שוב.");
  const { credential } = result.registrationInfo;
  await getDb()
    .insert(passkeys)
    .values({
      id: credential.id,
      userId: user.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: (credential.transports ?? []).join(","),
      name,
    });
  await recordAudit({ userId: user.id, action: "passkey_added", entityType: "user", entityId: user.id, detail: name });
}

export async function removePasskey(user: SessionUser, id: string) {
  const [removed] = await getDb()
    .delete(passkeys)
    .where(and(eq(passkeys.id, id), eq(passkeys.userId, user.id)))
    .returning({ name: passkeys.name });
  if (!removed) throw new SignInError("המכשיר לא נמצא", 404);
  await recordAudit({ userId: user.id, action: "passkey_removed", entityType: "user", entityId: user.id, detail: removed.name });
}

/** No name is asked for, so this says nothing about who has an account. */
export async function passkeyChallenge(origin: string) {
  await requireMethod("passkey");
  const options = await generateAuthenticationOptions({ rpID: rpId(origin), userVerification: "required" });
  await saveChallenge(options.challenge, null);
  return options;
}

export async function signInWithPasskey(origin: string, response: AuthenticationResponseJSON): Promise<SessionUser> {
  await requireMethod("passkey");
  const db = getDb();
  const [row] = await db
    .select({ key: passkeys, email: users.email, active: users.active })
    .from(passkeys)
    .innerJoin(users, eq(users.id, passkeys.userId))
    .where(eq(passkeys.id, response.id));
  const result =
    row?.active &&
    (await verifyAuthenticationResponse({
      response,
      expectedChallenge: (challenge) => spendChallenge(challenge, null),
      expectedOrigin: origin,
      expectedRPID: rpId(origin),
      requireUserVerification: true,
      credential: {
        id: row.key.id,
        publicKey: new Uint8Array(Buffer.from(row.key.publicKey, "base64url")),
        counter: row.key.counter,
        transports: transportsOf(row.key.transports),
      },
    }).catch((error: unknown) => {
      console.error("passkey was refused", error instanceof Error ? error.message : error);
      return null;
    }));
  if (!row || !result || !result.verified) {
    await recordAudit({ action: "login_failed", entityType: "user", detail: row?.email });
    throw new SignInError(REFUSED, 401);
  }
  await db
    .update(passkeys)
    .set({ counter: result.authenticationInfo.newCounter, lastUsedAt: new Date() })
    .where(eq(passkeys.id, row.key.id));
  return resolveUser(row.email);
}

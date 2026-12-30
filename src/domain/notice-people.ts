import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { noticePeople, roles, userRoles, users } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import {
  addressOf,
  invalidRecipients,
  kindsFor,
  NOTICE_KINDS,
  NOTIFY_CHANNELS,
  type NoticeKind,
  type NoticePerson,
  type NotifyChannel,
} from "@/domain/notify";
import { he } from "@/i18n/he";

/** Everyone who could get alerts, and the choices of those who were added. */
export async function listNoticePeople(): Promise<{ people: NoticePerson[]; others: NoticePerson[] }> {
  const db = getDb();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      active: users.active,
      role: roles.name,
      saved: noticePeople,
    })
    .from(users)
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(roles.id, userRoles.roleId))
    .leftJoin(noticePeople, eq(noticePeople.userId, users.id))
    .orderBy(users.name);
  const byId = new Map<string, NoticePerson & { added: boolean }>();
  for (const row of rows) {
    const person = byId.get(row.id) ?? {
      userId: row.id,
      name: row.name,
      active: row.active,
      roles: [],
      kinds: NOTICE_KINDS.filter((kind) => row.saved?.kinds.includes(kind)),
      channels: NOTIFY_CHANNELS.filter((channel) => row.saved?.channels.includes(channel)),
      profile: { email: row.email, telegram: "", whatsapp: row.phone ?? "" },
      own: {
        email: row.saved?.email ?? "",
        telegram: row.saved?.telegram ?? "",
        whatsapp: row.saved?.whatsapp ?? "",
      },
      added: row.saved !== null,
    };
    if (row.role) person.roles.push(row.role);
    byId.set(row.id, person);
  }
  const all = [...byId.values()].map(({ added, ...person }) => ({ added, person }));
  return {
    people: all.filter((row) => row.added).map((row) => row.person),
    others: all.filter((row) => !row.added && row.person.active).map((row) => row.person),
  };
}

export type NoticeChoice = {
  userId: string;
  kinds: NoticeKind[];
  channels: NotifyChannel[];
  own: Record<NotifyChannel, string>;
};

export async function saveNoticePerson(input: NoticeChoice, actorId: string) {
  const { people, others } = await listNoticePeople();
  const person = [...people, ...others].find((row) => row.userId === input.userId);
  if (!person) throw new Error(he.alerts.noUser);
  if (input.kinds.some((kind) => !kindsFor(person.roles).includes(kind))) throw new Error(he.alerts.adminKind);
  // The same address as the user's own is not stored, so it keeps following the user's details.
  const own = Object.fromEntries(
    NOTIFY_CHANNELS.map((channel) => {
      const value = input.own[channel].trim();
      return [channel, value === person.profile[channel] ? "" : value];
    }),
  ) as Record<NotifyChannel, string>;
  for (const channel of input.channels) {
    const address = addressOf({ own, profile: person.profile }, channel);
    if (!address) throw new Error(he.alerts.noAddress.replace("{channel}", he.alerts.channels[channel]));
    if (invalidRecipients(channel, [address]).length > 0) {
      throw new Error(he.mvp.testNoticeBadRecipient.replace("{value}", address));
    }
  }
  const values = {
    kinds: input.kinds,
    channels: input.channels,
    email: own.email || null,
    telegram: own.telegram || null,
    whatsapp: own.whatsapp || null,
    updatedAt: new Date(),
  };
  await getDb()
    .insert(noticePeople)
    .values({ userId: input.userId, ...values })
    .onConflictDoUpdate({ target: noticePeople.userId, set: values });
  await recordAudit({
    userId: actorId,
    action: "notice_person_saved",
    entityType: "user",
    entityId: input.userId,
    detail: person.name,
  });
}

export async function removeNoticePerson(userId: string, actorId: string) {
  const removed = await getDb()
    .delete(noticePeople)
    .where(eq(noticePeople.userId, userId))
    .returning({ id: noticePeople.userId });
  if (removed.length === 0) return;
  await recordAudit({ userId: actorId, action: "notice_person_removed", entityType: "user", entityId: userId });
}

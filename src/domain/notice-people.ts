import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { noticeContacts, noticePeople, roles, userDetails, userRoles, users } from "@/db/schema";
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

type Addresses = Record<NotifyChannel, string>;
type Saved = { kinds: string[]; channels: string[]; email: string | null; telegram: string | null; whatsapp: string | null };

const NOBODY: Addresses = { email: "", telegram: "", whatsapp: "" };

const choicesOf = (saved: Saved | null) => ({
  kinds: NOTICE_KINDS.filter((kind) => saved?.kinds.includes(kind)),
  channels: NOTIFY_CHANNELS.filter((channel) => saved?.channels.includes(channel)),
  own: { email: saved?.email ?? "", telegram: saved?.telegram ?? "", whatsapp: saved?.whatsapp ?? "" },
});

/** Everyone who gets alerts, users and others, and the active users who could be added. */
export async function listNoticePeople(): Promise<{ people: NoticePerson[]; others: NoticePerson[] }> {
  const db = getDb();
  const [rows, contacts] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        telegram: userDetails.telegram,
        active: users.active,
        role: roles.name,
        saved: noticePeople,
      })
      .from(users)
      .leftJoin(userRoles, eq(userRoles.userId, users.id))
      .leftJoin(roles, eq(roles.id, userRoles.roleId))
      .leftJoin(userDetails, eq(userDetails.userId, users.id))
      .leftJoin(noticePeople, eq(noticePeople.userId, users.id))
      .orderBy(users.name),
    db.select().from(noticeContacts).orderBy(noticeContacts.name),
  ]);
  const added: NoticePerson[] = [];
  const others: NoticePerson[] = [];
  const byId = new Map<string, NoticePerson>();
  for (const row of rows) {
    let person = byId.get(row.id);
    if (!person) {
      person = {
        id: row.id,
        contact: false,
        name: row.name,
        active: row.active,
        roles: [],
        profile: { email: row.email, telegram: row.telegram ?? "", whatsapp: row.phone ?? "" },
        ...choicesOf(row.saved),
      };
      byId.set(row.id, person);
      if (row.saved) added.push(person);
      else if (row.active) others.push(person);
    }
    if (row.role) person.roles.push(row.role);
  }
  const outside = contacts.map((row) => ({
    id: row.id,
    contact: true,
    name: row.name,
    active: true,
    roles: [],
    profile: NOBODY,
    ...choicesOf(row),
  }));
  return { people: [...added, ...outside], others };
}

export type NoticeChoice = {
  /** Missing for a new recipient who is not a user. */
  id?: string;
  contact: boolean;
  /** Only for someone who is not a user. */
  name?: string;
  kinds: NoticeKind[];
  channels: NotifyChannel[];
  own: Addresses;
};

export async function saveNoticePerson(input: NoticeChoice, actorId: string) {
  const { people, others } = await listNoticePeople();
  const known = [...people, ...others].find((row) => row.id === input.id && row.contact === input.contact);
  if (!known && (input.id || !input.contact)) throw new Error(he.alerts.noUser);
  const name = input.contact ? (input.name?.trim() ?? "") : known!.name;
  if (!name) throw new Error(he.alerts.noName);
  const profile = known?.profile ?? NOBODY;
  if (input.kinds.some((kind) => !kindsFor(known?.roles ?? []).includes(kind))) throw new Error(he.alerts.adminKind);
  if (input.kinds.length === 0) throw new Error(he.alerts.noKind);
  if (input.channels.length === 0) throw new Error(he.alerts.noChannel);
  // The same address as the user's own is not stored, so it keeps following the user's details.
  const own = Object.fromEntries(
    NOTIFY_CHANNELS.map((channel) => {
      const value = input.own[channel].trim();
      return [channel, value === profile[channel] ? "" : value];
    }),
  ) as Addresses;
  for (const channel of input.channels) {
    const address = addressOf({ own, profile }, channel);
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
  const db = getDb();
  let id = input.id;
  if (!input.contact) {
    await db
      .insert(noticePeople)
      .values({ userId: id!, ...values })
      .onConflictDoUpdate({ target: noticePeople.userId, set: values });
  } else if (id) {
    await db.update(noticeContacts).set({ name, ...values }).where(eq(noticeContacts.id, id));
  } else {
    [{ id }] = await db.insert(noticeContacts).values({ name, ...values }).returning({ id: noticeContacts.id });
  }
  await recordAudit({
    userId: actorId,
    action: "notice_person_saved",
    entityType: input.contact ? "notice_contact" : "user",
    entityId: id,
    detail: name,
  });
}

export async function removeNoticePerson(input: { id: string; contact: boolean }, actorId: string) {
  const db = getDb();
  const removed = input.contact
    ? await db.delete(noticeContacts).where(eq(noticeContacts.id, input.id)).returning({ id: noticeContacts.id })
    : await db.delete(noticePeople).where(eq(noticePeople.userId, input.id)).returning({ id: noticePeople.userId });
  if (removed.length === 0) return;
  await recordAudit({
    userId: actorId,
    action: "notice_person_removed",
    entityType: input.contact ? "notice_contact" : "user",
    entityId: input.id,
  });
}

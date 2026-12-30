import { isReadOnly } from "@/domain/access";
/** What each role may read from orders and products. Applied on the server, so the browser never receives the rest. */

const ORDER_CONTACT_ROLES = ["admin", "sales", "ops", "operations", "marketing", "packer"];
/** Who talks to customers. Also the only roles that list orders in forms. */
const CUSTOMER_ROLES = ["admin", "sales", "ops", "operations"];

const holds = (roles: string[], allowed: string[]) => roles.some((role) => allowed.includes(role));

const CONTACT_FIELDS = [
  "recipientPhone",
  "shipStreet",
  "shipHouseNumber",
  "couponCodeSnapshot",
  "channelName",
] as const;

/**
 * Picking needs the goods, not where the order came from or how to reach the
 * customer. Packing needs the address and phone for the label, not the email.
 */
export function orderDetailFor<T extends Record<(typeof CONTACT_FIELDS)[number] | "recipientEmail", unknown>>(
  roles: string[],
  order: T,
): Partial<T> {
  const visible: Partial<T> = { ...order };
  if (!holds(roles, CUSTOMER_ROLES)) delete visible.recipientEmail;
  if (!holds(roles, ORDER_CONTACT_ROLES)) {
    for (const field of CONTACT_FIELDS) delete visible[field];
  }
  return maskContactsFor(roles, visible);
}

/** Only what form dropdowns display: names, never prices, customers or notes. */
export function lookupsFor<L>(
  roles: string[],
  data: {
    products: Array<{ id: string; sku: string; description: string }>;
    locations: L[];
    orders: Array<{ id: string; externalId: string; status: string }>;
  },
) {
  return {
    products: data.products.map(({ id, sku, description }) => ({ id, sku, description })),
    locations: data.locations,
    orders: holds(roles, CUSTOMER_ROLES)
      ? data.orders.map(({ id, externalId, status }) => ({ id, externalId, status }))
      : [],
  };
}

const PACK_CONTACT_FIELDS = [
  "recipientPhone",
  "shipStreet",
  "shipHouseNumber",
  "shipFloor",
  "shipApartment",
] as const;

/** A tester sees the packing screen without the customer's phone and street. */
export function packTaskFor<T extends Record<(typeof PACK_CONTACT_FIELDS)[number], unknown>>(
  roles: string[],
  task: T,
): Partial<T> {
  const visible: Partial<T> = { ...task };
  if (!holds(roles, ORDER_CONTACT_ROLES)) {
    for (const field of PACK_CONTACT_FIELDS) delete visible[field];
  }
  return maskContactsFor(roles, visible);
}

const EMAIL = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g;
const PHONE = /\+?\d[\d\s-]{7,}\d/g;

/** Free text can hold an email or phone, so a tester gets it with both masked. */
export function maskContactsFor<T extends object>(roles: string[], row: T): T {
  if (!isReadOnly(roles)) return row;
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      ["notes", "deliveryInstruction", "explanation", "detail"].includes(key) && typeof value === "string"
        ? value.replace(EMAIL, "•••").replace(PHONE, "•••")
        : value,
    ]),
  ) as T;
}

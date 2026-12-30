/** What each role may read from orders and products. Applied on the server, so the browser never receives the rest. */

const ORDER_CONTACT_ROLES = ["admin", "sales", "ops", "operations", "marketing"];
/** Who talks to customers. Also the only roles that list orders in forms. */
const CUSTOMER_ROLES = ["admin", "sales", "ops", "operations"];

const holds = (roles: string[], allowed: string[]) => roles.some((role) => allowed.includes(role));

const CONTACT_FIELDS = [
  "recipientName",
  "recipientPhone",
  "shipStreet",
  "shipHouseNumber",
  "shipCity",
  "couponCodeSnapshot",
  "channelName",
] as const;

/**
 * Picking and packing need the goods, not who the customer is. The label and
 * the packing slip are printed by the server with what the courier needs.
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
  "recipientName",
  "recipientPhone",
  "shipStreet",
  "shipHouseNumber",
  "shipFloor",
  "shipApartment",
  "shipCity",
] as const;

/** Nobody sees the customer on the packing screen, whatever their role. */
export function packTaskFor<T extends Record<(typeof PACK_CONTACT_FIELDS)[number], unknown>>(task: T): Partial<T> {
  const visible: Partial<T> = { ...task };
  for (const field of PACK_CONTACT_FIELDS) delete visible[field];
  return maskContacts(visible);
}

const EMAIL = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g;
const PHONE = /\+?\d[\d\s-]{7,}\d/g;

/** Free text can hold an email or phone. Only people who talk to customers get it whole. */
export function maskContactsFor<T extends object>(roles: string[], row: T): T {
  return holds(roles, CUSTOMER_ROLES) ? row : maskContacts(row);
}

/** The same row with emails and phones hidden, for the floor screens. */
export function maskContacts<T extends object>(row: T): T {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      ["notes", "deliveryInstruction", "explanation", "detail"].includes(key) && typeof value === "string"
        ? value.replace(EMAIL, "•••").replace(PHONE, "•••")
        : value,
    ]),
  ) as T;
}

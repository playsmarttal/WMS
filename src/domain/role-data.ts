/** What each role may read from orders and products. Applied on the server, so the browser never receives the rest. */

const ORDER_CONTACT_ROLES = ["admin", "sales", "ops", "operations", "marketing", "packer"];
const ORDER_LIST_ROLES = ["admin", "sales", "ops", "operations"];

const holds = (roles: string[], allowed: string[]) => roles.some((role) => allowed.includes(role));

const CONTACT_FIELDS = [
  "recipientPhone",
  "shipStreet",
  "shipHouseNumber",
  "couponCodeSnapshot",
  "channelName",
] as const;

/** Picking needs the goods, not where the order came from or how to reach the customer. */
export function orderDetailFor<T extends Record<(typeof CONTACT_FIELDS)[number], unknown>>(
  roles: string[],
  order: T,
): Partial<T> {
  if (holds(roles, ORDER_CONTACT_ROLES)) return order;
  const visible: Partial<T> = { ...order };
  for (const field of CONTACT_FIELDS) delete visible[field];
  return visible;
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
    orders: holds(roles, ORDER_LIST_ROLES)
      ? data.orders.map(({ id, externalId, status }) => ({ id, externalId, status }))
      : [],
  };
}

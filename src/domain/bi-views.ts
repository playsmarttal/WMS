/** Which business view each role opens on, and which ones it may open. */
export type BiView = "management" | "operations" | "marketing" | "sales";

/** Order matters: the first view a person may open is the one they land on. */
export const BI_VIEWS: BiView[] = ["management", "marketing", "sales", "operations"];

const VIEW_ROLES: Record<BiView, readonly string[]> = {
  management: ["admin"],
  marketing: ["admin", "marketing", "qa"],
  sales: ["admin", "sales", "qa"],
  operations: ["admin", "ops", "operations", "purchasing", "qa"],
};

export const BI_ROLES = ["marketing", "sales", "ops", "operations", "purchasing"] as const;

export function biViewsFor(roles: string[]): BiView[] {
  return BI_VIEWS.filter((view) => VIEW_ROLES[view].some((role) => roles.includes(role)));
}

export function canOpenBiView(roles: string[], view: BiView) {
  return biViewsFor(roles).includes(view);
}

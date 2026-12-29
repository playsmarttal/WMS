/** Screen access by role. Admin opens every screen. */
export const SCREEN_ROLES = {
  pick: ["picker", "ops", "operations"],
  pack: ["packer", "ops", "operations"],
  handover: ["packer", "ops", "operations"],
  orders: ["sales", "ops", "operations"],
  stock: ["ops", "operations", "marketing"],
  ops: ["ops", "operations", "sales", "marketing"],
  audit: ["ops", "operations", "developer"],
  users: ["admin"],
  products: ["ops", "operations", "purchasing", "admin"],
  receiving: ["receiving", "ops", "operations"],
  locations: ["ops", "operations", "receiving"],
  returns: ["ops", "operations"],
  counts: ["ops", "operations", "picker"],
  policies: ["admin"],
  promotions: ["marketing"],
  reports: ["marketing", "ops", "operations"],
  bi: ["marketing", "sales", "ops", "operations", "purchasing"],
  notices: ["ops", "operations", "admin"],
  history: ["ops", "operations", "marketing"],
  settings: ["admin"],
} as const;

export type Screen = keyof typeof SCREEN_ROLES;

export const ROLE_LABELS: Record<string, string> = {
  admin: "ניהול",
  ops: "תפעול",
  picker: "ליקוט",
  packer: "אריזה",
  sales: "מכירות",
  marketing: "שיווק",
  operations: "תפעול",
  receiving: "קבלה",
  purchasing: "רכש",
  developer: "פיתוח",
};

/** Roles an admin can give. The older "ops" role means the same as "operations". */
export const ASSIGNABLE_ROLES = [
  "picker",
  "packer",
  "receiving",
  "operations",
  "sales",
  "marketing",
  "purchasing",
  "developer",
  "admin",
] as const;

export function roleLabel(role: string) {
  return ROLE_LABELS[role] ?? role;
}

export function canAccess(roles: string[], screen: Screen) {
  if (roles.includes("admin")) return true;
  const allowed: readonly string[] = SCREEN_ROLES[screen];
  const held = new Set(roles);
  if (held.has("operations")) held.add("ops");
  if (held.has("ops")) held.add("operations");
  return [...held].some((role) => allowed.includes(role));
}

export function deniedText(allowed: string[], held: string[]) {
  const need = allowed.map(roleLabel).join(", ");
  const has = held.filter(Boolean).map(roleLabel).join(", ") || "ללא תפקיד";
  return `אין הרשאה. נדרש: ${need}. התפקיד שלך: ${has}.`;
}

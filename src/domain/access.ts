/** Screen access by role. Admin opens every screen. */
export const SCREEN_ROLES = {
  pick: ["picker", "ops"],
  pack: ["packer", "ops"],
  handover: ["packer", "ops"],
  orders: ["sales", "ops"],
  stock: ["ops", "marketing"],
  ops: ["ops", "sales", "marketing"],
  audit: ["ops"],
} as const;

export type Screen = keyof typeof SCREEN_ROLES;

export const ROLE_LABELS: Record<string, string> = {
  admin: "ניהול",
  ops: "תפעול",
  picker: "ליקוט",
  packer: "אריזה",
  sales: "מכירות",
  marketing: "שיווק",
};

export function roleLabel(role: string) {
  return ROLE_LABELS[role] ?? role;
}

export function canAccess(roles: string[], screen: Screen) {
  if (roles.includes("admin")) return true;
  const allowed: readonly string[] = SCREEN_ROLES[screen];
  return roles.some((role) => allowed.includes(role));
}

export function deniedText(allowed: string[], held: string[]) {
  const need = allowed.map(roleLabel).join(", ");
  const has = held.filter(Boolean).map(roleLabel).join(", ") || "ללא תפקיד";
  return `אין הרשאה. נדרש: ${need}. התפקיד שלך: ${has}.`;
}

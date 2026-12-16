/** Columns with their own control. A custom filter cannot use these. */
export const PREDEFINED_AUDIT_FIELDS = ["search", "user", "action", "entity"] as const;

/** Event fields that have no built-in control. */
export const CUSTOM_AUDIT_FIELDS = ["detail", "entityId", "time"] as const;

export type CustomAuditField = (typeof CUSTOM_AUDIT_FIELDS)[number];

export type CustomAuditFilter = {
  field: CustomAuditField;
  value: string;
};

export function parseCustomAuditParam(raw: string): CustomAuditFilter | null {
  const split = raw.indexOf(":");
  if (split < 1) return null;
  const field = raw.slice(0, split);
  if (!(CUSTOM_AUDIT_FIELDS as readonly string[]).includes(field)) return null;
  const value = raw.slice(split + 1).trim().slice(0, 80);
  if (!value) return null;
  return { field: field as CustomAuditField, value };
}

/** Turn a typed date into the timestamp text Postgres stores. */
export function timeMatchNeedle(value: string) {
  const trimmed = value.trim();
  const dmy = trimmed.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (!dmy) return trimmed.slice(0, 80);
  return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
}

/** Every active user, including people who have never written an audit row. */
export function auditUserOptions(directory: Array<{ id: string; name: string }>) {
  return [...directory].sort((a, b) => a.name.localeCompare(b.name, "he"));
}

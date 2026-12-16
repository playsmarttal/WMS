/** Every active user, including people who have never written an audit row. */
export function auditUserOptions(directory: Array<{ id: string; name: string }>) {
  return [...directory].sort((a, b) => a.name.localeCompare(b.name, "he"));
}

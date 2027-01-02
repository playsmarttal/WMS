import type { Change } from "./store";

/** he.ts and globals.css serve every screen, so sharing them says nothing by itself. */
const SHARED = new Set(["src/i18n/he.ts", "src/app/globals.css"]);

export type Overlap = { other: Change; screens: string[]; sameParts: boolean };

/** Other changes in progress that touch the same screens or the same parts of a screen. */
export function overlaps(change: Pick<Change, "id" | "screens" | "files">, others: Change[]): Overlap[] {
  return others.flatMap((other) => {
    if (other.id === change.id) return [];
    const screens = change.screens.filter((screen) => other.screens.includes(screen));
    const sameParts = change.files.some((file) => !SHARED.has(file) && other.files.includes(file));
    return screens.length > 0 || sameParts ? [{ other, screens, sameParts }] : [];
  });
}

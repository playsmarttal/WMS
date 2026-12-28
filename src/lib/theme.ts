export type ThemePreference = "light" | "dark" | "system";

const THEME_KEY = "wms.theme";

export function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function readThemePreference(): ThemePreference {
  if (typeof localStorage === "undefined") return "system";
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return isThemePreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function writeThemePreference(value: ThemePreference) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(THEME_KEY, value);
  } catch {
    /* quota / private mode */
  }
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean) {
  if (preference === "system") return prefersDark ? "dark" : "light";
  return preference;
}

export function applyTheme(preference: ThemePreference) {
  if (typeof document === "undefined") return;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = resolveTheme(preference, prefersDark);
  document.documentElement.style.colorScheme = resolveTheme(preference, prefersDark);
}

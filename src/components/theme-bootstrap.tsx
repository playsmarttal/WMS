"use client";

import { useEffect } from "react";
import { applyTheme, isThemePreference, readThemePreference, writeThemePreference } from "@/lib/theme";

export function ThemeBootstrap() {
  useEffect(() => {
    const local = readThemePreference();
    applyTheme(local);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMedia = () => applyTheme(readThemePreference());
    media.addEventListener("change", onMedia);

    fetch("/api/mvp?view=settings")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const theme = (data.rows as Array<{ key: string; value: string }> | undefined)?.find(
          (row) => row.key === "theme",
        )?.value;
        if (!isThemePreference(theme)) return;
        if (local === "system") {
          writeThemePreference(theme);
          applyTheme(theme);
        }
      })
      .catch(() => undefined);

    return () => media.removeEventListener("change", onMedia);
  }, []);

  return null;
}

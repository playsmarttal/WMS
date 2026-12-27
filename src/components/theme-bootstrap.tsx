"use client";

import { useEffect } from "react";
import { applyTheme, readThemePreference } from "@/lib/theme";

export function ThemeBootstrap() {
  useEffect(() => {
    applyTheme(readThemePreference());
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMedia = () => applyTheme(readThemePreference());
    media.addEventListener("change", onMedia);
    return () => media.removeEventListener("change", onMedia);
  }, []);

  return null;
}

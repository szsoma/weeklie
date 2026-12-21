import { useEffect, useState } from "react";

export type ThemeMode = "system" | "light" | "dark";

const THEME_STORAGE_KEY = "weeklie.theme";
const THEME_MODES: ThemeMode[] = ["system", "light", "dark"];
/** --bg in index.css: the color of the browser's bar, or the window's when installed. */
const BAR_COLORS = { light: "#f5f5f3", dark: "#0e1012" };

function isThemeMode(value: string | null): value is ThemeMode {
  return value !== null && THEME_MODES.includes(value as ThemeMode);
}

function readStoredTheme(): ThemeMode {
  try {
    const stored = globalThis.localStorage?.getItem(THEME_STORAGE_KEY) ?? null;
    return isThemeMode(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

/** index.html has one color per system theme; a chosen theme needs its own color in both. */
function colorBar(theme: ThemeMode) {
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const system = meta.media.includes("dark") ? "dark" : "light";
    meta.content = BAR_COLORS[theme === "system" ? system : theme];
  });
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);

  useEffect(() => {
    colorBar(theme);
    if (theme === "system") {
      try {
        globalThis.localStorage?.removeItem(THEME_STORAGE_KEY);
      } catch {
        // Ignore storage failures.
      }
      delete document.documentElement.dataset.theme;
      return;
    }

    try {
      globalThis.localStorage?.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures.
    }
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return { theme, setTheme };
}

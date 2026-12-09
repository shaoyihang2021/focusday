import type { Accent, ThemeMode } from "../types";
import { isTauri } from "./env";

// Theme / accent live in `settings` (persisted by the store) as the source of
// truth. The tiny localStorage mirror below is only read before the async store
// hydration finishes, so the first paint does not flash the wrong scheme. Keep
// both writes here — nothing else should touch these keys directly.
const THEME_KEY = "fd-theme";
const ACCENT_KEY = "fd-accent";

/** Reads the last theme choice before React hydrates the app. */
export function readThemeFromStorage(): ThemeMode | null {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* ignore */
  }
  return null;
}

/** Reads the last accent choice before React hydrates the app. */
export function readAccentFromStorage(): Accent | null {
  try {
    const raw = localStorage.getItem(ACCENT_KEY) as Accent | null;
    if (raw && ["tomato", "ocean", "violet", "forest", "orange", "birthday"].includes(raw)) return raw;
  } catch {
    /* ignore */
  }
  return null;
}

export function resolveDark(mode: ThemeMode): boolean {
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return mode === "dark" || (mode === "system" && prefersDark);
}

/**
 * Tells the OS to paint the native window chrome (title bar, caption buttons)
 * in the same scheme as the app, so dark mode stays dark all the way to the top.
 */
async function applyWindowTheme(mode: ThemeMode): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    // In `system` mode, hand control back to the OS (setTheme(null) follows the
    // system). Forcing a concrete light/dark value here would pin the WebView's
    // `prefers-color-scheme`, so "follow system" would never react to changes.
    await getCurrentWindow().setTheme(mode === "system" ? null : mode);
  } catch (err) {
    console.warn("[focusday] failed to set window theme", err);
  }
}

export function applyTheme(mode: ThemeMode): void {
  const dark = resolveDark(mode);
  document.documentElement.classList.toggle("dark", dark);
  void applyWindowTheme(mode);
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    /* ignore */
  }
}

/** Switches the accent scheme by setting `data-accent` on <html>. */
export function applyAccent(accent: Accent): void {
  document.documentElement.dataset.accent = accent;
  try {
    localStorage.setItem(ACCENT_KEY, accent);
  } catch {
    /* ignore */
  }
}

/** Re-applies the theme when the OS switches between light and dark. */
export function watchSystemTheme(getMode: () => ThemeMode): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => {
    if (getMode() === "system") applyTheme("system");
  };
  mq.addEventListener("change", handler);
  return () => mq.removeEventListener("change", handler);
}

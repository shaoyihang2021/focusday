import type { Accent, ThemeMode } from "../types";
import { isTauri } from "./env";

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
    localStorage.setItem("fd-theme", mode);
  } catch {
    /* ignore */
  }
}

/** Switches the accent scheme by setting `data-accent` on <html>. */
export function applyAccent(accent: Accent): void {
  document.documentElement.dataset.accent = accent;
  try {
    localStorage.setItem("fd-accent", accent);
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

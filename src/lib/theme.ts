import type { Accent, GiftTheme, ThemeMode } from "../types";
import { brandPalette } from "./color";
import { isTauri } from "./env";

// Theme / accent live in `settings` (persisted by the store) as the source of
// truth. The tiny localStorage mirror below is only read before the async store
// hydration finishes, so the first paint does not flash the wrong scheme. Keep
// both writes here — nothing else should touch these keys directly.
const THEME_KEY = "fd-theme";
const ACCENT_KEY = "fd-accent";
/** Derived brand tokens of the free-form accent, mirrored for the first paint. */
const ACCENT_VARS_KEY = "fd-accent-vars";

const CUSTOM_VAR_NAMES = [
  "--fd-custom-brand",
  "--fd-custom-brand-deep",
  "--fd-custom-brand-soft",
  "--fd-custom-brand-dark",
  "--fd-custom-brand-deep-dark",
  "--fd-custom-brand-soft-dark",
] as const;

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
    if (raw && ["tomato", "ocean", "violet", "forest", "orange", "birthday", "custom"].includes(raw)) return raw;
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

/**
 * Switches the accent scheme by setting `data-accent` on <html>. For the
 * free-form `custom` accent the six derived brand tokens are written inline,
 * which lets index.css pick the light or dark set via the `.dark` class without
 * re-deriving on every theme toggle.
 */
export function applyAccent(accent: Accent, customAccent: string | null = null): void {
  const root = document.documentElement;
  const palette = accent === "custom" && customAccent ? brandPalette(customAccent) : null;
  // A custom accent without a usable colour would leave the tokens undefined,
  // so fall back to the default scheme instead of rendering transparent brand
  // surfaces.
  const effective: Accent = accent === "custom" && !palette ? "tomato" : accent;
  root.dataset.accent = effective;

  const values: Record<string, string> = palette
    ? {
        "--fd-custom-brand": palette.light.brand,
        "--fd-custom-brand-deep": palette.light.deep,
        "--fd-custom-brand-soft": palette.light.soft,
        "--fd-custom-brand-dark": palette.dark.brand,
        "--fd-custom-brand-deep-dark": palette.dark.deep,
        "--fd-custom-brand-soft-dark": palette.dark.soft,
      }
    : {};
  for (const name of CUSTOM_VAR_NAMES) {
    const value = values[name];
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }

  try {
    localStorage.setItem(ACCENT_KEY, effective);
    localStorage.setItem(ACCENT_VARS_KEY, JSON.stringify(values));
  } catch {
    /* ignore */
  }
}

/**
 * 礼物版主题：在 <html> 上打 `data-gift-theme`，让样式表切换
 * 生日点缀或瑜白的玉石质感。传进来的应当是「实际生效」的主题。
 */
export function applyGiftTheme(theme: GiftTheme): void {
  document.documentElement.dataset.giftTheme = theme;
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

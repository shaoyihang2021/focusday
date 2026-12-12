/**
 * Colour maths shared by the free-form accent scheme and the countdown colour
 * picker. Everything here is pure so it can be unit tested without a DOM.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Hsv {
  /** Hue in degrees, 0 – 360. */
  h: number;
  /** Saturation, 0 – 1. */
  s: number;
  /** Value (brightness), 0 – 1. */
  v: number;
}

/** The three brand tokens derived from one hand-picked colour. */
export interface BrandPalette {
  brand: string;
  deep: string;
  soft: string;
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** Accepts `#rgb`, `rgb`, `#rrggbb` and `rrggbb`; returns `#rrggbb` in lower case. */
export function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw
      .split("")
      .map((char) => char + char)
      .join("")}`.toLowerCase();
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toLowerCase()}`;
  return null;
}

export function hexToRgb(hex: string): Rgb | null {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const byte = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

export function hexToHsv(hex: string): Hsv | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
    if (h >= 360) h -= 360;
  }

  return {
    h,
    s: max === 0 ? 0 : delta / max,
    v: max,
  };
}

/** HSV -> hex. The six hue sectors are `[chroma, second, zero]` triples. */
export function hsvToHex({ h, s, v }: Hsv): string {
  const hue = ((h % 360) + 360) % 360;
  const value = clamp01(v);
  const chroma = value * clamp01(s);
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = value - chroma;
  const sectors: [number, number, number][] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ];
  const [r, g, b] = sectors[Math.floor(hue / 60) % 6];
  return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 });
}

/** Mixes `weight` of `target` into `rgb` (0 = unchanged, 1 = target). */
function mix(rgb: Rgb, target: Rgb, weight: number): Rgb {
  const w = clamp01(weight);
  return {
    r: rgb.r * (1 - w) + target.r * w,
    g: rgb.g * (1 - w) + target.g * w,
    b: rgb.b * (1 - w) + target.b * w,
  };
}

/** `rgba()` string used for the translucent brand tint. */
function tint(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return "transparent";
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Derives the light and dark brand tokens from one picked colour, mirroring how
 * the built-in accents darken for light mode and brighten for dark mode.
 */
export function brandPalette(hex: string): { light: BrandPalette; dark: BrandPalette } | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const black: Rgb = { r: 0, g: 0, b: 0 };
  const white: Rgb = { r: 255, g: 255, b: 255 };
  const base = rgbToHex(rgb);
  const lifted = rgbToHex(mix(rgb, white, 0.18));
  return {
    light: {
      brand: base,
      deep: rgbToHex(mix(rgb, black, 0.22)),
      soft: tint(base, 0.12),
    },
    dark: {
      brand: lifted,
      deep: rgbToHex(mix(rgb, white, 0.42)),
      soft: tint(lifted, 0.2),
    },
  };
}

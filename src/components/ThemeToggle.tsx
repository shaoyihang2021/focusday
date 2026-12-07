import type { ComponentType, SVGProps } from "react";
import { Moon, Sun } from "lucide-react";
import type { ThemeMode } from "../types";
import { cn } from "../lib/cn";

/**
 * Sun + moon merged with a diagonal slash — the "follow system" glyph. Paths
 * mirror lucide's `sun-moon`; the extra line reads as "automatic / no manual
 * override" without a third icon crowding the tiny toggle.
 */
function SunMoonSlash({ size = 15, ...rest }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <path d="M12 2v2" />
      <path d="M14.837 16.385a6 6 0 1 1-7.223-7.222c.624-.147.97.66.715 1.248a4 4 0 0 0 5.26 5.259c.589-.255 1.396.09 1.248.715" />
      <path d="M16 12a4 4 0 0 0-4-4" />
      <path d="m19 5-1.256 1.256" />
      <path d="M20 12h2" />
      <line x1="4" y1="4" x2="20" y2="20" />
    </svg>
  );
}

const OPTIONS: { value: ThemeMode; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { value: "light", label: "浅色", Icon: Sun },
  { value: "dark", label: "深色", Icon: Moon },
  { value: "system", label: "跟随系统", Icon: SunMoonSlash },
];

interface Props {
  value: ThemeMode;
  onChange: (mode: ThemeMode) => void;
  /** Render the Chinese label next to each icon (used in Settings). */
  labels?: boolean;
}

export function ThemeToggle({ value, onChange, labels = false }: Props) {
  return (
    <div className="flex items-center gap-0.5 rounded-full border border-line bg-solid p-1">
      {OPTIONS.map(({ value: v, label, Icon }) => (
        <button
          key={v}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200",
            value === v ? "bg-card text-brand shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          <Icon size={15} />
          {labels ? <span>{label}</span> : null}
        </button>
      ))}
    </div>
  );
}

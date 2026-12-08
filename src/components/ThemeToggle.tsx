import type { ComponentType } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "../types";
import { cn } from "../lib/cn";

const OPTIONS: { value: ThemeMode; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { value: "light", label: "浅色", Icon: Sun },
  { value: "dark", label: "深色", Icon: Moon },
  { value: "system", label: "跟随系统", Icon: Monitor },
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

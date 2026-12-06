import { cn } from "../lib/cn";

interface ColorSwatchProps {
  color: string;
  selected: boolean;
  label?: string;
  onClick: () => void;
  size?: "sm" | "md";
}

/**
 * Round colour picker button. Every swatch keeps the same outer size; the
 * selected one switches to a transparent ring with a small dot inside, without
 * scaling or extra rings, so the row never shifts.
 */
export function ColorSwatch({
  color,
  selected,
  label,
  onClick,
  size = "sm",
}: ColorSwatchProps) {
  return (
    <button
      type="button"
      aria-label={label ?? color}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "grid shrink-0 place-items-center rounded-full transition-colors",
        size === "sm" ? "h-6 w-6" : "h-7 w-7",
        selected && "border-2",
      )}
      style={
        selected
          ? { borderColor: color, backgroundColor: "transparent" }
          : { backgroundColor: color }
      }
    >
      {selected ? (
        <span
          className={cn("rounded-full", size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")}
          style={{ backgroundColor: color }}
        />
      ) : null}
    </button>
  );
}

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from "../lib/color";
import { cn } from "../lib/cn";

const PANEL_WIDTH = 236;

const RAINBOW =
  "conic-gradient(from 0deg, #ff3b30, #ff9500, #ffe000, #34c759, #00c7be, #007aff, #5856d6, #ff2d55, #ff3b30)";

const HUE_GRADIENT =
  "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)";

const clamp = (n: number, min = 0, max = 1): number => Math.min(max, Math.max(min, n));

interface CustomColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  /** Highlights the trigger when this custom colour is the active choice. */
  selected?: boolean;
  label?: string;
  size?: "sm" | "md";
}

/**
 * Free-form colour button: a rainbow swatch that opens an HSV panel (saturation
 * / brightness square, hue bar and hex input) so any colour can be picked, the
 * way Microsoft Paint does it. Rendered in a portal so it is never clipped by
 * scrolling cards or drawers.
 */
export function CustomColorPicker({
  value,
  onChange,
  selected = false,
  label = "自定义颜色",
  size = "sm",
}: CustomColorPickerProps) {
  const initial = hexToHsv(value) ?? { h: 0, s: 1, v: 1 };
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const [hsv, setHsv] = useState<Hsv>(initial);
  const [hexText, setHexText] = useState(value.toUpperCase());
  const hsvRef = useRef<Hsv>(initial);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  // Follow external changes (preset click, imported backup) without losing the
  // hue when the new colour is an equivalent grey or black.
  useEffect(() => {
    const parsed = hexToHsv(value);
    if (!parsed) return;
    if (hsvToHex(hsvRef.current) === normalizeHex(value)) {
      setHexText(value.toUpperCase());
      return;
    }
    hsvRef.current = parsed;
    setHsv(parsed);
    setHexText(value.toUpperCase());
  }, [value]);

  const apply = useCallback(
    (next: Hsv) => {
      hsvRef.current = next;
      setHsv(next);
      const hex = hsvToHex(next);
      setHexText(hex.toUpperCase());
      onChange(hex);
    },
    [onChange],
  );

  const trackArea = (clientX: number, clientY: number) => {
    const rect = areaRef.current?.getBoundingClientRect();
    if (!rect) return;
    apply({
      ...hsvRef.current,
      s: clamp((clientX - rect.left) / rect.width),
      v: 1 - clamp((clientY - rect.top) / rect.height),
    });
  };

  const trackHue = (clientX: number) => {
    const rect = hueRef.current?.getBoundingClientRect();
    if (!rect) return;
    apply({ ...hsvRef.current, h: clamp((clientX - rect.left) / rect.width) * 360 });
  };

  const onAreaPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    trackArea(event.clientX, event.clientY);
  };

  const onAreaPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    trackArea(event.clientX, event.clientY);
  };

  const onHuePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    trackHue(event.clientX);
  };

  const onHuePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    trackHue(event.clientX);
  };

  const onAreaKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.1 : 0.02;
    const current = hsvRef.current;
    let s = current.s;
    let v = current.v;
    switch (event.key) {
      case "ArrowLeft":
        s -= step;
        break;
      case "ArrowRight":
        s += step;
        break;
      case "ArrowUp":
        v += step;
        break;
      case "ArrowDown":
        v -= step;
        break;
      default:
        return;
    }
    event.preventDefault();
    apply({ ...current, s: clamp(s), v: clamp(v) });
  };

  const onHueKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1;
    const current = hsvRef.current;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      apply({ ...current, h: (((current.h - step) % 360) + 360) % 360 });
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      apply({ ...current, h: (current.h + step) % 360 });
    } else if (event.key === "Home") {
      event.preventDefault();
      apply({ ...current, h: 0 });
    } else if (event.key === "End") {
      event.preventDefault();
      apply({ ...current, h: 359 });
    }
  };

  const commitHex = () => {
    const normalized = normalizeHex(hexText);
    const next = normalized ? hexToHsv(normalized) : null;
    if (!normalized || !next) {
      setHexText(hsvToHex(hsvRef.current).toUpperCase());
      return;
    }
    hsvRef.current = next;
    setHsv(next);
    setHexText(normalized.toUpperCase());
    onChange(normalized);
  };

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const height = panelRef.current?.offsetHeight ?? 220;
    setPosition({
      left: clamp(
        rect.left + rect.width / 2 - PANEL_WIDTH / 2,
        8,
        Math.max(8, window.innerWidth - PANEL_WIDTH - 8),
      ),
      top:
        rect.bottom + 8 + height > window.innerHeight - 8
          ? Math.max(8, rect.top - height - 8)
          : rect.bottom + 8,
    });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onReflow = () => place();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open, place]);

  const currentHex = hsvToHex(hsv);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-pressed={selected}
        title="无极自选颜色"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "grid shrink-0 place-items-center rounded-full p-[2px] transition-transform hover:scale-105",
          size === "sm" ? "h-6 w-6" : "h-7 w-7",
        )}
        style={{
          background: RAINBOW,
          outline: selected ? `2px solid ${value}` : undefined,
          outlineOffset: selected ? 2 : undefined,
        }}
      >
        <span
          className="block h-full w-full rounded-full border-2 border-card"
          style={{ backgroundColor: selected ? value : "#ffffff" }}
        />
      </button>

      {open
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label="选择颜色"
              className="fd-pop fixed z-[60] rounded-2xl border border-line bg-card p-3 shadow-2xl"
              style={{ left: position.left, top: position.top, width: PANEL_WIDTH }}
            >
              <div
                ref={areaRef}
                role="slider"
                tabIndex={0}
                aria-label="饱和度与明度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(hsv.s * 100)}
                aria-valuetext={`饱和度 ${Math.round(hsv.s * 100)}%，明度 ${Math.round(
                  hsv.v * 100,
                )}%`}
                onPointerDown={onAreaPointerDown}
                onPointerMove={onAreaPointerMove}
                onKeyDown={onAreaKeyDown}
                className="relative h-32 w-full cursor-crosshair touch-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand"
                style={{
                  backgroundColor: `hsl(${hsv.h} 100% 50%)`,
                  backgroundImage:
                    "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
                }}
              >
                <span
                  className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
                  style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                    backgroundColor: currentHex,
                  }}
                />
              </div>

              <div
                ref={hueRef}
                role="slider"
                tabIndex={0}
                aria-label="色相"
                aria-valuemin={0}
                aria-valuemax={360}
                aria-valuenow={Math.round(hsv.h)}
                onPointerDown={onHuePointerDown}
                onPointerMove={onHuePointerMove}
                onKeyDown={onHueKeyDown}
                className="relative mt-3 h-3 w-full cursor-pointer touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand"
                style={{ background: HUE_GRADIENT }}
              >
                <span
                  className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                  style={{
                    left: `${(hsv.h / 360) * 100}%`,
                    backgroundColor: `hsl(${hsv.h} 100% 50%)`,
                  }}
                />
              </div>

              <div className="mt-3 flex items-center gap-2">
                <span
                  className="h-7 w-7 shrink-0 rounded-full border border-line"
                  style={{ backgroundColor: currentHex }}
                />
                <input
                  value={hexText}
                  aria-label="十六进制颜色值"
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(event) => setHexText(event.target.value)}
                  onBlur={commitHex}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitHex();
                    }
                  }}
                  className="h-8 w-full min-w-0 rounded-lg border border-line bg-solid px-2 font-mono text-xs uppercase text-ink outline-none focus:border-brand"
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

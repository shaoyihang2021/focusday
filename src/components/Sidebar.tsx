import { CalendarDays, ChartColumn, ListTodo, Settings as SettingsIcon, Timer } from "lucide-react";
import type { View } from "../types";
import { useAppStore } from "../store/useAppStore";
import { countdownInfo } from "../lib/date";
import { todayStat } from "../lib/stats";
import { cn } from "../lib/cn";
import { FishSymbol } from "./FishSymbol";

const NAV: { value: View; label: string; Icon: typeof Timer }[] = [
  { value: "pomodoro", label: "番茄钟", Icon: Timer },
  { value: "todos", label: "待办清单", Icon: ListTodo },
  { value: "countdowns", label: "倒数日", Icon: CalendarDays },
  { value: "stats", label: "统计", Icon: ChartColumn },
  { value: "settings", label: "设置", Icon: SettingsIcon },
];

interface Props {
  view: View;
  onChange: (view: View) => void;
}

export function Sidebar({ view, onChange }: Props) {
  const today = useAppStore((s) => todayStat(s.focusByDay).count);
  const openTodos = useAppStore((s) => s.todos.filter((t) => !t.done).length);
  const upcoming = useAppStore(
    (s) => s.countdowns.filter((c) => countdownInfo(c).upcoming).length,
  );

  const badge: Partial<Record<View, number>> = {
    todos: openTodos,
    countdowns: upcoming,
  };

  return (
    <aside className="hidden w-[212px] shrink-0 flex-col gap-1 border-r border-line bg-sidebar px-3 py-4 md:flex">
      <div className="mb-4 flex items-center gap-2.5 px-2">
        {/* 礼物版：品牌位置换成她的专属小鱼符号 */}
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-gradient-to-br from-amber-100 to-orange-200 text-[#a5623f] shadow-sm ring-1 ring-black/5 dark:from-orange-900/50 dark:to-amber-900/40 dark:text-orange-200">
          <FishSymbol size={26} weight={4.6} />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-bold tracking-tight text-ink">FocusDay</p>
          <p className="text-[11px] text-muted">刘子瑜 · 专属版</p>
        </div>
      </div>

      <nav className="flex flex-col gap-1">
        {NAV.map(({ value, label, Icon }) => {
          const active = view === value;
          const count = badge[value];
          return (
            <button
              key={value}
              type="button"
              onClick={() => onChange(value)}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-200",
                active
                  ? "bg-brand-soft font-semibold text-brand"
                  : "font-medium text-muted hover:bg-black/[0.04] hover:text-ink dark:hover:bg-white/[0.06]",
              )}
            >
              <Icon size={17} className={cn(active ? "text-brand" : "text-muted group-hover:text-ink")} />
              <span className="flex-1 text-left">{label}</span>
              {count ? (
                <span
                  className={cn(
                    "min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums",
                    active ? "bg-brand text-white" : "bg-black/[0.06] text-muted dark:bg-white/10",
                  )}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-2xl border border-line bg-card p-3.5 backdrop-blur">
        <p className="text-[11px] font-medium tracking-wide text-muted">今日已专注</p>
        <p className="mt-1 flex items-baseline gap-1">
          <span className="text-2xl font-bold tabular-nums text-ink">{today}</span>
          <span className="text-xs text-muted">个番茄</span>
        </p>
      </div>
    </aside>
  );
}

/** Phone navigation: the same five destinations in a thumb-reachable bar. */
export function MobileNav({ view, onChange }: Props) {
  return (
    <nav className="flex shrink-0 items-stretch border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {NAV.map(({ value, label, Icon }) => {
        const active = view === value;
        return (
          <button
            key={value}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => onChange(value)}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors",
              active ? "text-brand" : "text-muted",
            )}
          >
            <Icon
              size={19}
              className={cn(
                "transition-transform duration-200",
                active ? "scale-110 text-brand" : "text-muted",
              )}
            />
            {label}
          </button>
        );
      })}
    </nav>
  );
}

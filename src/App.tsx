import { useEffect, useRef, useState } from "react";
import { PanelTop, PanelTopClose, Plus } from "lucide-react";
import { Sidebar, MobileNav } from "./components/Sidebar";
import { ThemeToggle } from "./components/ThemeToggle";
import PomodoroView from "./components/PomodoroView";
import TodoView from "./components/TodoView";
import CountdownView from "./components/CountdownView";
import StatsView from "./components/StatsView";
import SettingsView from "./components/SettingsView";
import { BirthdayGuide } from "./components/BirthdayGuide";
import giftBg from "./assets/gift-background.jpg";
import { flushPersist, useAppStore } from "./store/useAppStore";
import { applyGiftTheme } from "./lib/theme";
import { syncCountdownWidgets } from "./lib/widget";
import { isDesktopRuntime, isMobileOS } from "./lib/env";
import { cn } from "./lib/cn";
import type { View } from "./types";

const META: Record<View, { title: string; subtitle: string }> = {
  pomodoro: { title: "番茄钟", subtitle: "专注于当下这一件事" },
  todos: { title: "待办清单", subtitle: "把大目标拆成一个个小番茄" },
  countdowns: { title: "倒数日", subtitle: "记下每一个值得期待的日子" },
  stats: { title: "统计", subtitle: "看看你的专注积累" },
  settings: { title: "设置", subtitle: "调成你喜欢的样子" },
};

let pendingPinnedIds: string[] = [];
let pinnedSyncChain: Promise<void> = Promise.resolve();

/**
 * Serialises widget syncing and always reads the newest pinned set after the
 * state has been flushed, so a newly opened window never loads stale data.
 */
function queueCountdownWidgetSync(ids: string[]): void {
  pendingPinnedIds = ids;
  pinnedSyncChain = pinnedSyncChain
    .then(async () => {
      await flushPersist();
      await syncCountdownWidgets(pendingPinnedIds);
    })
    .catch((err) => {
      console.warn("[focusday] countdown widget sync failed", err);
    });
}

export default function App() {
  const [view, setView] = useState<View>("pomodoro");
  const widgetOn = useAppStore((s) => s.widgetVisible);
  const setWidgetVisible = useAppStore((s) => s.setWidgetVisible);
  const syncWidgetVisible = useAppStore((s) => s.syncWidgetVisible);
  const theme = useAppStore((s) => s.settings.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  // 自定义背景优先，没有则用内置的柳榆壁纸。
  const appBackground = useAppStore((s) => s.settings.appBackground);
  const themeStyle = useAppStore((s) => s.settings.themeStyle);
  const themed = themeStyle !== "none";
  const contentRef = useRef<HTMLDivElement>(null);
  const desktop = isDesktopRuntime();
  const mobile = isMobileOS();

  // View-scoped actions live in the top bar, so their open / sorting state is
  // lifted here and passed down to the matching view.
  const countdownCount = useAppStore((s) => s.countdowns.length);
  const [countdownSorting, setCountdownSorting] = useState(false);
  const [todoCreateOpen, setTodoCreateOpen] = useState(false);
  const [countdownCreateOpen, setCountdownCreateOpen] = useState(false);
  // 设置里手动"回顾"时临时打开引导（不写入磁盘，关掉即失效）。
  const [guideReview, setGuideReview] = useState(false);

  // One desktop window per pinned countdown; Rust opens/closes the difference.
  const pinnedIds = useAppStore((s) =>
    s.countdowns
      .filter((c) => c.pinned)
      .map((c) => c.id)
      .join("|"),
  );

  useEffect(() => {
    if (!desktop) return;
    queueCountdownWidgetSync(pinnedIds ? pinnedIds.split("|") : []);
  }, [pinnedIds, desktop]);

  useEffect(() => {
    if (!desktop) return;
    syncWidgetVisible();
  }, [desktop, syncWidgetVisible]);

  // 主题切换时同步到 <html data-gift-theme>。
  useEffect(() => {
    applyGiftTheme(themeStyle);
  }, [themeStyle]);

  // Switching views should start at the top rather than keep the previous
  // scroll offset, which could hide headings and toolbars. Transient bar
  // actions (sorting, the create sheet) also close so they don't leak across
  // views or linger after navigating away.
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
    setCountdownSorting(false);
    setTodoCreateOpen(false);
    setCountdownCreateOpen(false);
  }, [view]);

  const toggleWidget = () => setWidgetVisible(!widgetOn);

  return (
    <div
      className={cn(
        "relative isolate flex h-full flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]",
        // Android runs edge-to-edge, so reserve the status bar instead of
        // letting the header sit under the notification shade. The 24px floor
        // covers older WebViews that report an inset of 0.
        mobile ? "pt-[max(env(safe-area-inset-top),24px)]" : "pt-[env(safe-area-inset-top)]",
      )}
    >
      {/* 礼物版背景：有主题时换成对应材质的柔光底，"无"用壁纸。 */}
      {themed ? (
        <div
          className={cn(
            "pointer-events-none absolute inset-0 -z-10 overflow-hidden",
            `fd-gift-surface-${themeStyle}`,
          )}
        >
          <div className="fd-gift-veil" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <img src={appBackground ?? giftBg} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-canvas/55 dark:bg-canvas/85" />
          <div className="absolute inset-0 bg-gradient-to-b from-white/10 to-transparent dark:from-black/25" />
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <Sidebar view={view} onChange={setView} />

        <main className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-card/80 px-4 backdrop-blur-xl md:h-16 md:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold tracking-tight text-ink">
                  {META[view].title}
                </h1>
                <p className="truncate text-xs text-muted">{META[view].subtitle}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {desktop ? (
                <button
                  type="button"
                  onClick={toggleWidget}
                  className={
                    "flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors " +
                    (widgetOn
                      ? "border-transparent bg-brand text-white"
                      : "border-line bg-card text-muted hover:text-ink")
                  }
                >
                  {widgetOn ? <PanelTopClose size={14} /> : <PanelTop size={14} />}
                  <span className="hidden sm:inline">桌面小组件</span>
                </button>
              ) : null}

              {desktop && view === "countdowns" && countdownCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setCountdownSorting((value) => !value)}
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                    countdownSorting
                      ? "border-transparent bg-brand text-white"
                      : "border-line bg-card text-muted hover:text-ink",
                  )}
                >
                  {countdownSorting ? "完成" : "排序"}
                </button>
              ) : null}

              {mobile && (view === "todos" || view === "countdowns") ? (
                <button
                  type="button"
                  aria-label={view === "todos" ? "新建任务" : "新建倒数日"}
                  onClick={() =>
                    view === "todos" ? setTodoCreateOpen(true) : setCountdownCreateOpen(true)
                  }
                  className="fd-primary grid h-9 w-9 place-items-center rounded-full shadow-md transition-transform active:scale-95"
                >
                  <Plus size={18} />
                </button>
              ) : null}

              {desktop ? <ThemeToggle value={theme} onChange={setTheme} /> : null}
            </div>
          </header>

          <div ref={contentRef} className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-6">
            <div key={view} className={cn(mobile && "fd-view-in")}>
              {view === "pomodoro" && <PomodoroView />}
              {view === "todos" && (
                <TodoView createOpen={todoCreateOpen} onCreateOpenChange={setTodoCreateOpen} />
              )}
              {view === "countdowns" && (
                <CountdownView
                  sorting={countdownSorting}
                  onSortingChange={setCountdownSorting}
                  createOpen={countdownCreateOpen}
                  onCreateOpenChange={setCountdownCreateOpen}
                />
              )}
              {view === "stats" && <StatsView />}
              {view === "settings" && <SettingsView onOpenGuide={() => setGuideReview(true)} />}
            </div>
          </div>
        </main>
      </div>

      <MobileNav view={view} onChange={setView} />

      <BirthdayGuide forceOpen={guideReview} onClose={() => setGuideReview(false)} />
    </div>
  );
}

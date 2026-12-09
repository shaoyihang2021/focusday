import { useEffect, useMemo, useRef, useState } from "react";
import { BellOff, Check, ChevronDown, ListTodo, Pause, Play, RotateCcw, SkipForward, Target } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { useNow } from "../hooks/useNow";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  MINUTES_RANGE,
  displaySeconds,
  durationFor,
  formatClock,
  humanizeMinutes,
  minutesFor,
  minutesKeyFor,
  modeLabel,
  roundInProgress,
  roundMinutes,
  timerProgress,
} from "../lib/timer";
import { todayStat } from "../lib/stats";
import { TIMER_PRESETS, activePresetId, presetHint } from "../lib/timerPresets";
import type { TimerMode, TimerTiming } from "../types";
import { Ring } from "./Ring";
import { Card, ConfirmDialog, Segmented, Stepper } from "./ui";
import { cn } from "../lib/cn";

type Phase = "focus" | "rest";

const PHASES: { value: Phase; label: string }[] = [
  { value: "focus", label: "专注" },
  { value: "rest", label: "休息" },
];

/** Short and long breaks are presets inside the break phase. */
const REST_PRESETS: { value: TimerMode; label: string }[] = [
  { value: "short", label: "短休息" },
  { value: "long", label: "长休息" },
];

const TIMINGS: { value: TimerTiming; label: string }[] = [
  { value: "countdown", label: "倒计时" },
  { value: "stopwatch", label: "正计时" },
];

export default function PomodoroView() {
  const timer = useAppStore((s) => s.timer);
  const settings = useAppStore((s) => s.settings);
  const todos = useAppStore((s) => s.todos);
  const toggleRun = useAppStore((s) => s.toggleRun);
  const resetTimer = useAppStore((s) => s.resetTimer);
  const skip = useAppStore((s) => s.skip);
  const setMode = useAppStore((s) => s.setMode);
  const setTiming = useAppStore((s) => s.setTiming);
  const finishStopwatch = useAppStore((s) => s.finishStopwatch);
  const setActiveTodo = useAppStore((s) => s.setActiveTodo);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const applyPreset = useAppStore((s) => s.applyPreset);
  const today = useAppStore((s) => todayStat(s.focusByDay));

  const now = useNow(250);
  // Phones get a smaller dial so the card never overflows a 360px screen.
  const narrow = useMediaQuery("(max-width: 639px)");
  const ringSize = narrow ? 232 : 268;
  const clock = displaySeconds(timer, now);
  const total = durationFor(timer.mode, settings);
  const progress = timerProgress(timer, settings, now);
  const isBreak = timer.mode !== "work";
  const stopwatchFocus = timer.timing === "stopwatch" && timer.mode === "work";
  const activeTodo = todos.find((t) => t.id === timer.activeTodoId) ?? null;
  // Stable reference: the reset-focus effect below runs on every render if this
  // array is rebuilt, which would undo ArrowUp/Down navigation immediately.
  const openTodos = useMemo(() => todos.filter((t) => !t.done), [todos]);
  const statusText = timer.running
    ? stopwatchFocus
      ? "正计时进行中"
      : "进行中"
    : stopwatchFocus
      ? clock > 0
        ? "已暂停"
        : "准备就绪"
      : clock < total
        ? "已暂停"
        : "准备就绪";
  // "专注时免打扰" only muffles FocusDay's own alerts during a running work round.
  const dndActive = settings.focusDnd && timer.running && timer.mode === "work";
  const phase: Phase = timer.mode === "work" ? "focus" : "rest";
  const range = MINUTES_RANGE[timer.mode];

  const [pendingMode, setPendingMode] = useState<TimerMode | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const pickerItems = ["不关联任务", ...openTodos.map((t) => t.title)];

  // Close on Escape or outside click; support ArrowUp/Down navigation.
  useEffect(() => {
    if (!pickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPickerOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusIndex((i) => (i + 1) % pickerItems.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusIndex((i) => (i - 1 + pickerItems.length) % pickerItems.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        // Execute the focused option.
        if (focusIndex === 0) {
          setActiveTodo(null);
        } else {
          const target = openTodos[focusIndex - 1];
          if (target) setActiveTodo(target.id);
        }
        setPickerOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setPickerOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [pickerOpen, focusIndex, openTodos, pickerItems.length, setActiveTodo]);

  // Reset focus index each time the picker opens.
  useEffect(() => {
    if (pickerOpen) {
      const current = timer.activeTodoId
        ? openTodos.findIndex((t) => t.id === timer.activeTodoId)
        : -1;
      setFocusIndex(current >= 0 ? current + 1 : 0);
    }
  }, [pickerOpen, timer.activeTodoId, openTodos]);

  // Switching modes rebuilds the clock from scratch, so a round that is running
  // or has already used time must be confirmed first. The switch itself waits
  // for the answer: nothing is applied while the dialog is open.
  const needsConfirm = roundInProgress(timer);
  const requestMode = (next: TimerMode) => {
    if (next === timer.mode) return;
    if (!needsConfirm) {
      setMode(next);
      return;
    }
    setPendingMode(next);
  };

  const changePhase = (next: Phase) => {
    if (next === "focus") {
      if (timer.mode !== "work") requestMode("work");
    } else if (timer.mode === "work") {
      requestMode("short");
    }
  };

  // Compute the key explicitly so TypeScript keeps the Partial<Settings> shape.
  const setMinutes = (value: number) => {
    const key = minutesKeyFor(timer.mode);
    updateSettings(
      key === "shortMin" ? { shortMin: value } : key === "longMin" ? { longMin: value } : { workMin: value },
      { rememberPreset: false },
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px]">
      <Card className="fd-pop flex flex-col items-center gap-7 px-5 py-7 sm:px-8 sm:py-9">
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Segmented options={PHASES} value={phase} onChange={changePhase} />
            {dndActive ? (
              <span
                title="专注时免打扰已开启：本段专注期间 FocusDay 不会发出提示音或系统通知"
                className="inline-flex items-center gap-1 rounded-lg bg-brand-soft px-2 py-1 text-[11px] font-medium text-brand"
              >
                <BellOff size={12} /> 免打扰中
              </span>
            ) : null}
          </div>

          {phase === "rest" ? (
            <Segmented options={REST_PRESETS} value={timer.mode} onChange={requestMode} />
          ) : (
            <div className={cn(timer.running && "pointer-events-none opacity-45")}>
              <Segmented options={TIMINGS} value={timer.timing} onChange={setTiming} />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="text-[11px] text-muted">预设</span>
            {TIMER_PRESETS.map((preset) => {
              const active = activePresetId(settings) === preset.id;
              const values = settings.presetValues[preset.id];
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={timer.running}
                  onClick={() => applyPreset(preset.id)}
                  title={
                    timer.running
                      ? "计时进行中，暂停或结束本轮后可切换预设"
                      : `${preset.label}：专注 ${values.workMin} · 短休息 ${values.shortMin} · 长休息 ${values.longMin}`
                  }
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-brand/40 bg-brand-soft text-brand"
                      : "border-line bg-card text-muted hover:text-ink",
                    timer.running && "cursor-not-allowed opacity-45",
                  )}
                >
                  {preset.label} {presetHint(values)}
                </button>
              );
            })}
          </div>

          {stopwatchFocus ? (
            <p className="text-xs text-muted">正计时不设时长，结束后按实际专注分钟记录。</p>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-1">
              <span className="text-xs text-muted">{modeLabel(timer.mode)}时长</span>
              {timer.running ? (
                // While a round is running its length is fixed, so only show it.
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {roundMinutes(timer)} 分钟
                </span>
              ) : (
                <Stepper
                  value={minutesFor(timer.mode, settings)}
                  min={range.min}
                  max={range.max}
                  suffix="分钟"
                  onChange={setMinutes}
                />
              )}
            </div>
          )}
        </div>

        {stopwatchFocus ? (
          <div
            className="grid place-items-center rounded-full border border-line bg-card"
            style={{ width: ringSize, height: ringSize }}
          >
            <div className="flex flex-col items-center">
              <span className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase">
                正计时
              </span>
              <span className="mt-1 text-[50px] leading-none font-bold tabular-nums tracking-tight text-ink sm:text-[58px]">
                {formatClock(clock)}
              </span>
              <span
                className={cn(
                  "mt-2.5 text-xs font-medium",
                  timer.running ? "fd-pulse text-brand" : "text-muted",
                )}
              >
                {statusText}
              </span>
            </div>
          </div>
        ) : (
          <Ring progress={progress} size={ringSize} stroke={narrow ? 12 : 14}>
            <span className="text-[11px] font-semibold tracking-[0.2em] text-muted uppercase">
              {modeLabel(timer.mode)}
            </span>
            <span className="mt-1 text-[50px] leading-none font-bold tabular-nums tracking-tight text-ink sm:text-[58px]">
              {formatClock(clock)}
            </span>
            <span
              className={cn(
                "mt-2.5 text-xs font-medium",
                timer.running ? "fd-pulse text-brand" : "text-muted",
              )}
            >
              {statusText}
            </span>
          </Ring>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={resetTimer}
            title="重置"
            className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-card text-muted transition-colors hover:text-ink"
          >
            <RotateCcw size={18} />
          </button>
          <button
            type="button"
            onClick={toggleRun}
            className={cn(
              "flex h-11 min-w-[136px] items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white transition-all",
              "fd-primary shadow-sm hover:brightness-105 active:scale-[0.98]",
            )}
          >
            {timer.running ? <Pause size={18} /> : <Play size={18} />}
            {timer.running ? "暂停" : isBreak ? "开始休息" : "开始专注"}
          </button>
          {stopwatchFocus ? (
            <button
              type="button"
              onClick={finishStopwatch}
              disabled={clock === 0}
              className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-line bg-card px-4 text-xs font-semibold text-ink transition-colors hover:bg-solid disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check size={16} /> 结束并记录
            </button>
          ) : (
            <button
              type="button"
              onClick={skip}
              title="跳过"
              className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-card text-muted transition-colors hover:text-ink"
            >
              <SkipForward size={18} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {Array.from({ length: Math.max(1, settings.longEvery) }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 w-6 rounded-full transition-colors",
                i < timer.round ? "bg-brand" : "bg-black/10 dark:bg-white/15",
              )}
            />
          ))}
          <span className="ml-2 text-xs text-muted">
            {timer.round}/{settings.longEvery} 后进入长休息
          </span>
        </div>
      </Card>

      <div className="flex flex-col gap-6">
        <Card className="fd-pop p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <Target size={16} className="text-brand" />
            当前专注任务
          </div>
          {openTodos.length === 0 ? (
            <p className="text-xs leading-relaxed text-muted">
              还没有待办。先去「待办清单」添加一个任务，就能把专注时间记在它头上。
            </p>
          ) : (
            <>
              <div>
                <button
                  ref={triggerRef}
                  type="button"
                  onClick={() => {
                    setPickerOpen((v) => !v);
                  }}
                  aria-haspopup="listbox"
                  aria-expanded={pickerOpen}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-solid py-2.5 pl-3.5 pr-4 text-sm text-ink outline-none transition-colors hover:border-brand/60 focus:border-brand"
                >
                  <span className={cn("truncate", activeTodo ? "text-ink" : "text-muted")}>
                    {activeTodo ? activeTodo.title : "不关联任务"}
                  </span>
                  <ChevronDown
                    size={16}
                    className={cn(
                      "shrink-0 text-muted transition-transform duration-200",
                      pickerOpen && "rotate-180",
                    )}
                  />
                </button>
                {pickerOpen ? (
                  <div
                    ref={pickerRef}
                    className="mt-2 overflow-hidden rounded-xl border border-line bg-card shadow-lg"
                  >
                    <ul
                      role="listbox"
                      aria-activedescendant={`fd-pick-${focusIndex}`}
                      className="max-h-56 divide-y divide-line overflow-y-auto py-1"
                    >
                      <li>
                        <button
                          id="fd-pick-0"
                          type="button"
                          role="option"
                          aria-selected={!timer.activeTodoId}
                          onClick={() => {
                            setActiveTodo(null);
                            setPickerOpen(false);
                            triggerRef.current?.focus();
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm transition-colors",
                            focusIndex === 0 && "bg-solid",
                            !timer.activeTodoId ? "text-brand" : "text-ink",
                          )}
                        >
                          <span className="truncate">不关联任务</span>
                          {!timer.activeTodoId ? <Check size={14} className="shrink-0" /> : null}
                        </button>
                      </li>
                      {openTodos.map((t, idx) => {
                        const i = idx + 1;
                        return (
                          <li key={t.id}>
                            <button
                              id={`fd-pick-${i}`}
                              type="button"
                              role="option"
                              aria-selected={t.id === timer.activeTodoId}
                              onClick={() => {
                                setActiveTodo(t.id);
                                setPickerOpen(false);
                                triggerRef.current?.focus();
                              }}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm transition-colors",
                                focusIndex === i && "bg-solid",
                                t.id === timer.activeTodoId ? "text-brand" : "text-ink",
                              )}
                            >
                              <span className="truncate">{t.title}</span>
                              {t.id === timer.activeTodoId ? (
                                <Check size={14} className="shrink-0" />
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
              {activeTodo ? (
                <div className="mt-3 rounded-xl bg-brand-soft px-3 py-2.5">
                  <p className="truncate text-sm font-medium text-ink">{activeTodo.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    已完成 {activeTodo.completed} / {activeTodo.estimate} 个番茄
                    {activeTodo.focusMinutes > 0 ? (
                      <span className="ml-1.5 text-muted">
                        · 已专注 {humanizeMinutes(activeTodo.focusMinutes)}
                      </span>
                    ) : null}
                    {activeTodo.completed >= activeTodo.estimate ? (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-brand">
                        <Check size={12} /> 达标
                      </span>
                    ) : null}
                  </p>
                </div>
              ) : null}
            </>
          )}
        </Card>

        <Card className="fd-pop grid grid-cols-2 gap-4 p-5">
          <div>
            <p className="text-[11px] font-medium tracking-wide text-muted">今日番茄</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-ink">{today.count}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium tracking-wide text-muted">今日专注时长</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-ink">
              {today.minutes}
              <span className="ml-0.5 text-sm font-medium text-muted">min</span>
            </p>
          </div>
        </Card>

        {openTodos.length > 0 ? (
          <Card className="fd-pop flex-1 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
              <ListTodo size={16} className="text-brand" />
              待办速览
            </div>
            <ul className="flex flex-col gap-2">
              {openTodos.slice(0, 4).map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTodo(t.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      t.id === timer.activeTodoId
                        ? "border-brand/40 bg-brand-soft"
                        : "border-line bg-card hover:bg-solid",
                    )}
                  >
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-line text-[10px] font-semibold text-muted">
                      {t.completed}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{t.title}</span>
                    <span className="text-[11px] tabular-nums text-muted">{t.estimate}🍅</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      <ConfirmDialog
        open={pendingMode !== null}
        title={`切换会重置本轮${modeLabel(timer.mode)}`}
        description={`本轮已经开始计时，切换到「${pendingMode ? modeLabel(pendingMode) : ""}」后会重新开始，本轮进度不会保留。`}
        confirmText="继续切换"
        cancelText="留在本轮"
        onConfirm={() => {
          if (pendingMode) setMode(pendingMode);
          setPendingMode(null);
        }}
        onCancel={() => setPendingMode(null)}
      />
    </div>
  );
}

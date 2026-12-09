import type { Settings, TimerMode, TimerState, TimerTiming, Todo } from "../types";
import {
  durationFor,
  initialSeconds,
  roundMinutes,
} from "../lib/timer";
import { activePresetId, defaultPresetValues, rememberPresetEdit } from "../lib/timerPresets";
import { todayISO } from "../lib/date";

/** A timer transition reads current state + settings and returns the next
 *  TimerState. It must be pure — no set() calls, no side-effects. */
export type TimerTransition = (timer: TimerState, settings: Settings) => TimerState;

// ---------- Start / Pause / Reset ----------

export function transitionStart(timer: TimerState, settings: Settings): TimerState {
  if (timer.timing === "stopwatch" && timer.mode === "work") {
    const elapsed = Math.max(0, timer.remaining);
    return {
      ...timer,
      running: true,
      endAt: null,
      startedAt: Date.now() - elapsed * 1000,
      remaining: elapsed,
    };
  }
  const fresh = timer.remaining <= 0;
  const remaining = fresh ? initialSeconds(timer.mode, settings, timer.timing) : timer.remaining;
  const duration = fresh || timer.duration <= 0 ? remaining : timer.duration;
  if (!Number.isFinite(remaining) || !Number.isFinite(duration) || remaining <= 0 || duration <= 0) {
    return timer;
  }
  return {
    ...timer,
    running: true,
    remaining,
    duration,
    startedAt: null,
    endAt: Date.now() + remaining * 1000,
  };
}

export function transitionPause(timer: TimerState): TimerState {
  if (!timer.running) return timer;
  if (timer.timing === "stopwatch" && timer.mode === "work") {
    const elapsed = timer.startedAt
      ? Math.max(0, (Date.now() - timer.startedAt) / 1000)
      : Math.max(0, timer.remaining);
    return { ...timer, running: false, endAt: null, startedAt: null, remaining: elapsed };
  }
  const remaining = timer.endAt
    ? Math.max(0, (timer.endAt - Date.now()) / 1000)
    : timer.remaining;
  return { ...timer, running: false, endAt: null, remaining };
}

export function transitionReset(timer: TimerState, settings: Settings): TimerState {
  const remaining = initialSeconds(timer.mode, settings, timer.timing);
  return {
    ...timer,
    running: false,
    endAt: null,
    startedAt: null,
    remaining,
    duration: remaining,
    round: 0,
  };
}

// ---------- Skip / SetMode / SetTiming ----------

export function transitionSkip(timer: TimerState, settings: Settings): TimerState {
  const nextMode: TimerMode = timer.mode === "work" ? "short" : "work";
  const remaining = initialSeconds(nextMode, settings, timer.timing);
  return {
    ...timer,
    mode: nextMode,
    running: false,
    endAt: null,
    startedAt: null,
    remaining,
    duration: remaining,
  };
}

export function transitionSetMode(mode: TimerMode): TimerTransition {
  return (timer, settings) => {
    const remaining = initialSeconds(mode, settings, timer.timing);
    return {
      ...timer,
      mode,
      running: false,
      endAt: null,
      startedAt: null,
      remaining,
      duration: remaining,
    };
  };
}

export function transitionSetTiming(timing: TimerTiming): TimerTransition {
  return (timer, settings) => {
    if (timer.running) return timer;
    const remaining = initialSeconds(timer.mode, settings, timing);
    return {
      ...timer,
      timing,
      running: false,
      endAt: null,
      startedAt: null,
      remaining,
      duration: remaining,
    };
  };
}

// ---------- FinishStopwatch ----------

export interface StopwatchResult {
  minutes: number;           // whole minutes earned
  remainingMinutes: number;  // leftover seconds that didn't cross a minute
  nextTimer: TimerState;
}

export function finishStopwatchTransition(
  timer: TimerState,
  settings: Settings,
): StopwatchResult | null {
  if (timer.timing !== "stopwatch" || timer.mode !== "work") return null;
  const seconds =
    timer.running && timer.startedAt
      ? Math.max(0, Math.floor((Date.now() - timer.startedAt) / 1000))
      : Math.max(0, timer.remaining);
  const minutes = seconds < 60 ? 0 : Math.round(seconds / 60);
  const nextMode: TimerMode = "short";
  const nextRemaining = durationFor(nextMode, settings);
  return {
    minutes,
    remainingMinutes: seconds - minutes * 60,
    nextTimer: {
      ...timer,
      mode: nextMode,
      running: false,
      endAt: null,
      startedAt: null,
      remaining: nextRemaining,
      duration: nextRemaining,
    },
  };
}

// ---------- CompleteSession ----------

export interface CompleteResult {
  workedMinutes: number;
  nextTimer: TimerState;
  autoStart: boolean;
}

export function completeSessionTransition(
  timer: TimerState,
  settings: Settings,
): CompleteResult {
  const finished = timer.mode;
  let workedMinutes = finished === "work" ? roundMinutes(timer) : 0;
  if (finished === "work" && timer.timing === "countdown" && workedMinutes <= 0) {
    const safeDuration = initialSeconds(timer.mode, settings, timer.timing);
    return {
      workedMinutes: 0,
      autoStart: false,
      nextTimer: {
        ...timer,
        running: false,
        endAt: null,
        startedAt: null,
        remaining: safeDuration,
        duration: safeDuration,
      },
    };
  }
  const every = Math.max(1, settings.longEvery);
  const nextRound = finished === "work" ? timer.round + 1 : timer.round;
  const nextMode: TimerMode =
    finished === "work" ? (nextRound % every === 0 ? "long" : "short") : "work";
  const nextDuration = initialSeconds(nextMode, settings, timer.timing);
  const autoStart =
    settings.autoStart && nextDuration > 0 && !(timer.timing === "stopwatch" && nextMode === "work");

  return {
    workedMinutes,
    autoStart,
    nextTimer: {
      ...timer,
      mode: nextMode,
      round: finished === "work" ? nextRound % every : timer.round,
      running: autoStart,
      endAt: autoStart ? Date.now() + nextDuration * 1000 : null,
      startedAt: null,
      remaining: nextDuration,
      duration: nextDuration,
    },
  };
}

// ---------- Focus / Todo accounting (side-effect-like but pure enough) ----------

export function addFocusMinutesToTodo(todos: Todo[], todoId: string | null, minutes: number): Todo[] {
  if (minutes <= 0 || !todoId) return todos;
  return todos.map((t) =>
    t.id === todoId ? { ...t, focusMinutes: t.focusMinutes + minutes } : t,
  );
}

export function incrementCompletedForTodo(todos: Todo[], todoId: string | null): Todo[] {
  if (!todoId) return todos;
  return todos.map((t) =>
    t.id === todoId
      ? { ...t, completed: t.completed + 1 }
      : t,
  );
}

export function updateFocusByDay(
  focusByDay: Record<string, { minutes: number; count: number }>,
  minutes: number,
): Record<string, { minutes: number; count: number }> {
  if (minutes <= 0) return focusByDay;
  const key = todayISO();
  const previous = focusByDay[key] ?? { minutes: 0, count: 0 };
  return {
    ...focusByDay,
    [key]: {
      minutes: previous.minutes + minutes,
      count: previous.count + 1,
    },
  };
}

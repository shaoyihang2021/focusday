import { create } from "zustand";
import type {
  AppState,
  Countdown,
  CountdownCalendar,
  CountdownRepeat,
  CountdownStyle,
  RepeatMode,
  Settings,
  Tag,
  ThemeMode,
  TimerMode,
  TimerTiming,
  PresetId,
  TimerState,
  Todo,
} from "../types";
import {
  defaultSettings,
  defaultState,
  defaultTags,
  defaultTimer,
  sanitizeState,
} from "./defaults";
import { broadcastState, loadState, onRemoteState, saveState } from "./persist";
import { initialSeconds } from "../lib/timer";
import { todayISO } from "../lib/date";
import { ensureNotificationPermission, notify, playChime } from "../lib/notify";
import { applyAccent, applyGiftTheme, applyTheme } from "../lib/theme";
import { setWidgetVisible as applyWidgetVisible, watchWidgetVisibility } from "../lib/widget";
import {
  addFocusMinutesToTodo,
  completeSessionTransition,
  finishStopwatchTransition,
  incrementCompletedForTodo,
  transitionPause,
  transitionReset,
  transitionSetMode,
  transitionSetTiming,
  transitionSkip,
  transitionStart,
  updateFocusByDay,
} from "./timerEngine";
import {
  clearCompletedTodos,
  createCountdown,
  createStep,
  createTodo,
  findOrCreateTag,
  reorderCountdowns,
  reorderSteps,
  removeCountdownFromList,
  removeStepFromTodos,
  removeTagFromLists,
  removeTodoFromList,
  rolloverRepeats,
  toggleCountdownPinned,
  toggleDone,
  toggleStepOnTodo,
  updateCountdownInList,
  updateTodoInList,
} from "./todosEngine";
import type { NewCountdownInput, NewTodoInput } from "./todosEngine";
import {
  computeAppliedPreset,
  computeResetPresets,
  computeUpdatedSettings,
} from "./settingsEngine";
import { GIFT_NAME, nextBirthdayISO } from "../lib/gift";

export interface NewCountdown {
  title: string;
  date: string;
  color: string;
  note?: string;
  repeat: CountdownRepeat;
  intervalDays?: number;
  style: CountdownStyle;
  subtitleEn?: string;
  calendar?: CountdownCalendar;
  leapMonth?: boolean;
}

interface Actions {
  /** Replaces the whole data slice (used on boot and on cross-window sync). */
  hydrate: (next: AppState) => void;

  addTodo: (
    title: string,
    estimate: number,
    priority: Todo["priority"],
    tagIds?: string[],
    repeat?: RepeatMode,
  ) => void;
  updateTodo: (id: string, patch: Partial<Omit<Todo, "id">>) => void;
  toggleTodo: (id: string) => void;
  removeTodo: (id: string) => void;
  clearDoneTodos: () => void;
  setActiveTodo: (id: string | null) => void;

  /** Creates a tag, or returns the existing one with the same name. */
  addTag: (name: string) => Tag | null;
  /** Deletes a tag and strips it from every todo. */
  removeTag: (id: string) => void;

  /** Checklist items inside a todo. */
  addStep: (todoId: string, title: string) => void;
  toggleStep: (todoId: string, stepId: string) => void;
  removeStep: (todoId: string, stepId: string) => void;
  /** Moves a step to a new index (drag and drop reordering). */
  moveStep: (todoId: string, from: number, to: number) => void;

  /** Reopens repeating tasks that were completed on an earlier day. */
  rolloverRepeats: () => void;

  addCountdown: (input: NewCountdown) => void;
  updateCountdown: (id: string, patch: Partial<Omit<Countdown, "id">>) => void;
  removeCountdown: (id: string) => void;
  togglePinned: (id: string) => void;
  /** Writes `order = index` for the listed countdowns; others are untouched. */
  setCountdownOrder: (ids: string[]) => void;

  updateSettings: (patch: Partial<Settings>, options?: { rememberPreset?: boolean }) => void;
  /** Applies a preset chip using the numbers it currently remembers. */
  applyPreset: (id: PresetId) => void;
  /** Restores the three quick presets to their factory numbers and syncs the current lengths. */
  resetPresets: () => void;
  setTheme: (theme: ThemeMode) => void;

  /** Shows / hides the desktop widget; every entry point shares this state. */
  setWidgetVisible: (visible: boolean) => void;
  /** Loads the real window state and follows tray / widget-side changes. */
  syncWidgetVisible: () => void;

  start: () => void;
  pause: () => void;
  toggleRun: () => void;
  resetTimer: () => void;
  skip: () => void;
  setMode: (mode: TimerMode) => void;
  /** Switch between countdown and stopwatch (ignored while running). */
  setTiming: (timing: TimerTiming) => void;
  /** Records a stopwatch round and moves to a short break. */
  finishStopwatch: () => void;
  /** Called by the engine when the countdown reaches zero. */
  completeSession: () => void;

  resetAll: () => void;
}

// `widgetVisible` mirrors a Tauri window that lives outside this store, so it is
// deliberately not part of AppState and not persisted with the app data. Keeping
// it here lets the tray, the widget window and the main window share one flag.
export type Store = AppState & { widgetVisible: boolean } & Actions;

const snapshot = (s: Store): AppState => ({
  todos: s.todos,
  tags: s.tags,
  countdowns: s.countdowns,
  settings: s.settings,
  timer: s.timer,
  focusByDay: s.focusByDay,
});

let applyingRemote = false;
let saveHandle: number | undefined;

function persist(state: Store): void {
  if (applyingRemote) return;
  const data = snapshot(state);
  void broadcastState(data);
  window.clearTimeout(saveHandle);
  saveHandle = window.setTimeout(() => void saveState(data), 300);
}

/** Writes the current state immediately, bypassing the 300ms debounce. */
export async function flushPersist(): Promise<void> {
  window.clearTimeout(saveHandle);
  await saveState(snapshot(useAppStore.getState()));
}

export const useAppStore = create<Store>((set, get) => ({
  ...defaultState,
  widgetVisible: false,

  hydrate: (next) => {
    set({
      todos: next.todos,
      tags: next.tags,
      countdowns: next.countdowns,
      settings: next.settings,
      timer: next.timer,
      focusByDay: next.focusByDay,
    });
    applyTheme(next.settings.theme);
    applyAccent(next.settings.accent, next.settings.customAccent);
    applyGiftTheme(next.settings.themeStyle);
  },

  addTodo: (title, estimate, priority, tagIds = [], repeat = "none") => {
    const input: NewTodoInput = { title, estimate, priority, tagIds, repeat };
    const todo = createTodo(input);
    if (!todo) return;
    set((s) => ({ todos: [todo, ...s.todos] }));
  },

  addTag: (name) => {
    const { tags } = get();
    const next = findOrCreateTag(tags, name);
    if (!next) return null;
    if (tags.includes(next)) return next;
    set((s) => ({ tags: [...s.tags, next] }));
    return next;
  },

  removeTag: (id) =>
    set((s) => removeTagFromLists(s.tags, s.todos, id)),

  updateTodo: (id, patch) =>
    set((s) => ({ todos: updateTodoInList(s.todos, id, patch) })),

  addStep: (todoId, title) => {
    const step = createStep(todoId, title);
    if (!step) return;
    set((s) => ({
      todos: s.todos.map((t) => (t.id === todoId ? { ...t, steps: [...t.steps, step] } : t)),
    }));
  },

  toggleStep: (todoId, stepId) =>
    set((s) => ({ todos: toggleStepOnTodo(s.todos, todoId, stepId) })),

  removeStep: (todoId, stepId) =>
    set((s) => ({ todos: removeStepFromTodos(s.todos, todoId, stepId) })),

  moveStep: (todoId, from, to) =>
    set((s) => ({ todos: reorderSteps(s.todos, todoId, from, to) })),

  rolloverRepeats: () => {
    const { todos } = get();
    const next = rolloverRepeats(todos);
    if (next.some((todo, i) => todo !== todos[i])) set({ todos: next });
  },

  toggleTodo: (id) =>
    set((s) => {
      const todos = toggleDone(s.todos, id);
      const target = todos.find((t) => t.id === id);
      const activeNow = target?.done ?? false;
      return {
        todos,
        timer:
          s.timer.activeTodoId === id && activeNow
            ? { ...s.timer, activeTodoId: null }
            : s.timer,
      };
    }),

  removeTodo: (id) =>
    set((s) => ({
      todos: removeTodoFromList(s.todos, id),
      timer: s.timer.activeTodoId === id ? { ...s.timer, activeTodoId: null } : s.timer,
    })),

  clearDoneTodos: () =>
    set((s) => {
      const todos = clearCompletedTodos(s.todos);
      const activeAlive = todos.some((t) => t.id === s.timer.activeTodoId);
      return {
        todos,
        timer: activeAlive ? s.timer : { ...s.timer, activeTodoId: null },
      };
    }),

  setActiveTodo: (id) => set((s) => ({ timer: { ...s.timer, activeTodoId: id } })),

  addCountdown: (input) => {
    const result = createCountdown(input as NewCountdownInput);
    if (!result) return;
    set((s) => ({ countdowns: [result, ...s.countdowns] }));
  },

  updateCountdown: (id, patch) =>
    set((s) => ({ countdowns: updateCountdownInList(s.countdowns, id, patch) })),

  removeCountdown: (id) =>
    set((s) => ({ countdowns: removeCountdownFromList(s.countdowns, id) })),

  togglePinned: (id) =>
    set((s) => ({ countdowns: toggleCountdownPinned(s.countdowns, id) })),

  setCountdownOrder: (ids) =>
    set((s) => ({ countdowns: reorderCountdowns(s.countdowns, ids) })),

  updateSettings: (patch, options) => {
    const { settings, timer } = get();
    const { nextSettings, nextTimer, shouldRequestNotifyPerm } = computeUpdatedSettings(
      settings,
      timer,
      patch,
      options,
    );
    set({ settings: nextSettings, timer: nextTimer });
    applyTheme(nextSettings.theme);
    applyAccent(nextSettings.accent, nextSettings.customAccent);
    applyGiftTheme(nextSettings.themeStyle);
    if (shouldRequestNotifyPerm) void ensureNotificationPermission();
  },

  applyPreset: (id) => {
    const { settings, timer } = get();
    const { nextSettings, nextTimer } = computeAppliedPreset(settings, timer, id);
    set({ settings: nextSettings, timer: nextTimer });
  },

  resetPresets: () => {
    const { settings, timer } = get();
    const { nextSettings, nextTimer } = computeResetPresets(settings, timer);
    set({ settings: nextSettings, timer: nextTimer });
  },

  setTheme: (theme) => {
    set((s) => ({ settings: { ...s.settings, theme } }));
    applyTheme(theme);
  },

  setWidgetVisible: (visible) => {
    set({ widgetVisible: visible });
    void applyWidgetVisible(visible);
  },

  syncWidgetVisible: () => {
    void watchWidgetVisibility((visible) => set({ widgetVisible: visible }));
  },

  start: () => {
    const { timer, settings } = get();
    set({ timer: transitionStart(timer, settings) });
  },

  pause: () => {
    const { timer } = get();
    set({ timer: transitionPause(timer) });
  },

  toggleRun: () => (get().timer.running ? get().pause() : get().start()),

  resetTimer: () => {
    const { timer, settings } = get();
    set({ timer: transitionReset(timer, settings) });
  },

  skip: () => {
    const { timer, settings } = get();
    set({ timer: transitionSkip(timer, settings) });
  },

  setMode: (mode) => {
    const { timer, settings } = get();
    set({ timer: transitionSetMode(mode)(timer, settings) });
  },

  setTiming: (timing) => {
    const { timer, settings } = get();
    set({ timer: transitionSetTiming(timing)(timer, settings) });
  },

  finishStopwatch: () => {
    const { timer, settings, todos, focusByDay } = get();
    const result = finishStopwatchTransition(timer, settings);
    if (!result) return;

    const activeId = timer.activeTodoId;
    const nextTodos = addFocusMinutesToTodo(todos, activeId, result.minutes);
    const nextFocusByDay = updateFocusByDay(focusByDay, result.minutes);

    set({
      todos: nextTodos,
      focusByDay: nextFocusByDay,
      timer: result.nextTimer,
    });

    if (result.minutes > 0) {
      if (settings.sound) playChime();
      if (settings.notify) {
        void notify(
          `正计时结束 · 已记录 ${result.minutes} 分钟专注`,
          "起身活动一下，休息也是生产力。",
        );
      }
    }
  },

  completeSession: () => {
    const { timer, settings, todos, focusByDay } = get();
    const finished = timer.mode;
    const result = completeSessionTransition(timer, settings);
    const workedMinutes = result.workedMinutes;

    let nextTodos = todos;
    if (finished === "work" && workedMinutes > 0) {
      const activeId = timer.activeTodoId;
      nextTodos = addFocusMinutesToTodo(todos, activeId, workedMinutes);
      nextTodos = incrementCompletedForTodo(nextTodos, activeId);
    }

    const nextFocusByDay =
      finished === "work" ? updateFocusByDay(focusByDay, workedMinutes) : focusByDay;

    set({
      todos: nextTodos,
      focusByDay: nextFocusByDay,
      timer: result.nextTimer,
    });

    const silent = settings.focusDnd && finished === "work";
    if (settings.sound && !silent) playChime();
    if (settings.notify && !silent) {
      void notify(
        finished === "work" ? "专注结束 · 收获一颗番茄 🍅" : "休息结束 · 该回来啦 ☕️",
        finished === "work" ? "起身活动一下，休息也是生产力。" : "开始下一轮专注吧。",
      );
    }
  },

  resetAll: () => {
    set({
      ...defaultState,
      tags: [...defaultTags],
      settings: { ...defaultSettings },
      timer: { ...defaultTimer },
      focusByDay: {},
    });
    applyTheme(defaultSettings.theme);
    applyAccent(defaultSettings.accent, defaultSettings.customAccent);
    applyGiftTheme(defaultSettings.themeStyle);
  },
}));

/** Builds the state used when a window boots. The main window cancels any
 *  session left by a previous process; secondary windows keep the shared timer. */
export function resolveBootState(loaded: Partial<AppState> | null, resetTimer: boolean): AppState {
  const next = sanitizeState(loaded);
  if (resetTimer) next.timer = transitionReset(next.timer, next.settings);
  return next;
}

/** Boots the store: load from disk, wire cross-window sync and persistence. */
export async function initStore(options: { resetTimer?: boolean } = {}): Promise<void> {
  const loaded = await loadState();
  useAppStore.getState().hydrate(resolveBootState(loaded, options.resetTimer === true));

  await onRemoteState((remote) => {
    applyingRemote = true;
    useAppStore.getState().hydrate(sanitizeState(remote));
    applyingRemote = false;
  });

  useAppStore.subscribe((state) => persist(state));

  // 礼物版：仅在首次运行（没有任何本地存档）时，种下她的生日倒数日。
  // 用 title 去重，保证多窗口或后续版本都不会重复添加、也不会覆盖已有数据。
  if (loaded === null) {
    const state = useAppStore.getState();
    const title = `${GIFT_NAME}的生日`;
    if (!state.countdowns.some((c) => c.title === title)) {
      state.addCountdown({
        title,
        date: nextBirthdayISO(),
        color: "#ff8a1f",
        note: "生日快乐 🎂",
        repeat: "yearly",
        style: "classic",
        calendar: "solar",
      });
    }
  }
}

/**
 * Runs the timer engine. Only the main window should start it so that a single
 * window owns session completion (notifications, counters).
 */
export function startEngine(): () => void {
  let lastDay = todayISO();

  const id = window.setInterval(() => {
    const { timer, completeSession, rolloverRepeats } = useAppStore.getState();
    if (timer.running && timer.endAt && Date.now() >= timer.endAt) completeSession();

    // Reopen daily repeating tasks when the app is left running overnight.
    const day = todayISO();
    if (day !== lastDay) {
      lastDay = day;
      rolloverRepeats();
    }
  }, 250);
  return () => window.clearInterval(id);
}

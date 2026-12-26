import type {
  Accent,
  AppState,
  Countdown,
  CountdownCalendar,
  CountdownRepeat,
  CountdownStyle,
  DayStat,
  FocusByDay,
  GiftTheme,
  NoiseType,
  Point,
  PresetId,
  Settings,
  SubStep,
  Tag,
  TimerPresetValues,
  TimerMode,
  TimerState,
  TimerTiming,
  Todo,
  WidgetContent,
  WidgetSize,
} from "../types";
import { MAX_INTERVAL_DAYS, MIN_INTERVAL_DAYS } from "../lib/countdown";
import { TIMER_PRESETS, defaultPresetValues } from "../lib/timerPresets";
import { MINUTES_RANGE } from "../lib/timer";
import { daysInMonth } from "../lib/date";
import { lunarToSolar } from "../lib/lunar";
import { normalizeHex } from "../lib/color";

export const defaultSettings: Settings = {
  workMin: 25,
  shortMin: 5,
  longMin: 15,
  presetValues: defaultPresetValues,
  longEvery: 4,
  dailyGoalMin: 120,
  weeklyGoalMin: 600,
  autoStart: false,
  sound: true,
  notify: true,
  widgetAlwaysOnTop: true,
  widgetOpacity: 0.92,
  countdownWidgetOpacity: 1,
  widgetSize: "medium",
  widgetSkin: "glass",
  widgetBackground: null,
  widgetBackgroundDim: 0.4,
  widgetShow: { ring: true, today: true, countdown: true, todo: true },
  widgetLocked: false,
  widgetPos: null,
  noise: "off",
  customNoise: null,
  focusDnd: false,
  noiseVolume: 0.3,
  noiseTone: 0.72,
  noiseBass: 0,
  trayCountdown: true,
  hotkey: "",
  autoLaunch: false,
  closeToTray: true,
  theme: "system",
  accent: "orange",
  customAccent: null,
  themeStyle: "jade",
  enableBirthdayBadge: true,
  birthdayGuideVersion: 0,
  appBackground: null,
};

export const ACCENTS: Accent[] = ["tomato", "ocean", "violet", "forest", "orange", "custom"];

export const GIFT_THEMES: GiftTheme[] = ["none", "jade", "orange", "violet", "forest"];

/**
 * 主题对应的强调色：刘橘 / 流紫 / 柳绿各按名字对应，
 * 瑜白与「无」只是材质或壁纸，不覆盖用户选的强调色。
 */
export function accentForGiftTheme(theme: GiftTheme): Accent | null {
  switch (theme) {
    case "orange":
      return "orange";
    case "violet":
      return "violet";
    case "forest":
      return "forest";
    default:
      return null;
  }
}

export const WIDGET_SKINS = ["glass", "solid", "outline", "ghost"] as const;
export const NOISE_TYPES = [
  "off",
  "light_rain",
  "medium_rain",
  "heavy_rain",
  "campfire",
  "forest",
  "classroom",
  "library",
  "custom",
] as const;

/** Older saved values are mapped to the closest new built-in so upgrades don't
 *  silently switch the sound off or leave an unknown type behind. */
const LEGACY_NOISE: Record<string, NoiseType> = {
  rain: "medium_rain",
  cafe: "classroom",
  white: "library",
  pink: "library",
  brown: "campfire",
};

export function mapLegacyNoiseType(raw: unknown, customNoise: string | null): NoiseType {
  if (typeof raw !== "string") return "off";
  if (raw === "custom") {
    const hasPath = typeof customNoise === "string" && customNoise.trim().length > 0;
    return hasPath ? "custom" : "library";
  }
  if ((NOISE_TYPES as readonly string[]).includes(raw)) return raw as NoiseType;
  if (raw in LEGACY_NOISE) return LEGACY_NOISE[raw];
  return "off";
}

/** Palette offered when creating a tag, cycled by index. */
export const TAG_COLORS = [
  "#007aff",
  "#5856d6",
  "#34c759",
  "#ff9500",
  "#ff2d55",
  "#30b0c7",
  "#ff3b30",
  "#5e5ce6",
];

/** Tags available on a fresh install so the feature is immediately usable. */
export const defaultTags: Tag[] = [
  { id: "tag-work", name: "工作", color: "#007aff" },
  { id: "tag-study", name: "学习", color: "#5856d6" },
  { id: "tag-life", name: "生活", color: "#34c759" },
];

/** Multipliers applied to the widget window's base size (324 × 216). */
export const widgetScale: Record<WidgetSize, number> = {
  small: 0.85,
  medium: 1,
  large: 1.25,
};

export const defaultTimer: TimerState = {
  mode: "work",
  timing: "countdown",
  duration: defaultSettings.workMin * 60,
  running: false,
  endAt: null,
  remaining: defaultSettings.workMin * 60,
  startedAt: null,
  round: 0,
  activeTodoId: null,
};

export const defaultState: AppState = {
  todos: [],
  tags: defaultTags,
  countdowns: [],
  settings: defaultSettings,
  timer: defaultTimer,
  focusByDay: {},
};

const asNumber = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const asBool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

/** Accepts only inline image data URLs of a sane size. */
const asImage = (value: unknown): string | null =>
  typeof value === "string" && value.startsWith("data:image/") && value.length <= 4_000_000
    ? value
    : null;

const asPoint = (value: unknown): Point | null => {
  if (!value || typeof value !== "object") return null;
  const p = value as { x?: unknown; y?: unknown };
  return typeof p.x === "number" && typeof p.y === "number" && Number.isFinite(p.x) && Number.isFinite(p.y)
    ? { x: p.x, y: p.y }
    : null;
};

export function isValidSolarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function isValidCountdownDate(value: unknown, calendar: unknown, leapMonth: unknown): value is string {
  if (!isValidSolarDate(value)) return false;
  if (calendar !== "lunar") return true;
  const [year, month, day] = value.split("-").map(Number);
  return lunarToSolar(year, month, day, leapMonth === true) !== null;
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

const isTag = (value: unknown): value is Tag => {
  if (!value || typeof value !== "object") return false;
  const t = value as Partial<Tag>;
  return (
    typeof t.id === "string" &&
    t.id !== "" &&
    typeof t.name === "string" &&
    typeof t.color === "string"
  );
};

const isTodo = (value: unknown): value is Todo => {
  if (!value || typeof value !== "object") return false;
  const todo = value as Partial<Todo>;
  return typeof todo.id === "string" && todo.id !== "" && typeof todo.title === "string";
};

const isCountdown = (value: unknown): value is Countdown => {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Countdown>;
  return (
    typeof item.id === "string" && item.id !== "" && typeof item.title === "string" &&
    isValidCountdownDate(item.date, item.calendar, item.leapMonth)
  );
};

const isSubStep = (value: unknown): value is SubStep => {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<SubStep>;
  return typeof s.id === "string" && s.id !== "" && typeof s.title === "string";
};

/** Keeps only well-formed checklist items, defaulting `done` to false. */
function sanitizeSteps(value: unknown): SubStep[] {
  if (!Array.isArray(value)) return [];
  return uniqueById(value.filter(isSubStep)).map((step) => ({
    id: step.id,
    title: step.title,
    done: asBool(step.done, false),
  }));
}

function sanitizeWidgetShow(value: unknown): WidgetContent {
  const raw = (value ?? {}) as Partial<WidgetContent>;
  return {
    ring: asBool(raw.ring, defaultSettings.widgetShow.ring),
    today: asBool(raw.today, defaultSettings.widgetShow.today),
    countdown: asBool(raw.countdown, defaultSettings.widgetShow.countdown),
    todo: asBool(raw.todo, defaultSettings.widgetShow.todo),
  };
}

function clampMinutes(value: unknown, range: { min: number; max: number }, fallback: number): number {
  return Math.min(range.max, Math.max(range.min, Math.round(asNumber(value, fallback))));
}

/** Keeps remembered preset numbers inside the same ranges as the steppers. */
function sanitizePresets(value: unknown): Record<PresetId, TimerPresetValues> {
  const raw = (value ?? {}) as Partial<Record<PresetId, Partial<TimerPresetValues>>>;
  const out = {} as Record<PresetId, TimerPresetValues>;
  for (const preset of TIMER_PRESETS) {
    const entry = raw[preset.id] ?? {};
    out[preset.id] = {
      workMin: clampMinutes(entry.workMin, MINUTES_RANGE.work, preset.defaults.workMin),
      shortMin: clampMinutes(entry.shortMin, MINUTES_RANGE.short, preset.defaults.shortMin),
      longMin: clampMinutes(entry.longMin, MINUTES_RANGE.long, preset.defaults.longMin),
    };
  }
  return out;
}

/** Epoch ms of the start of the current local day. */
export const startOfTodayMs = (): number => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/**
 * Reopens repeating tasks that were finished on an earlier day, so a daily
 * habit shows up fresh again. Its checklist is reset too, keeping the
 * "task done <=> all steps done" invariant intact. Idempotent — safe to run on
 * every load.
 */
export function rolloverRepeats(todos: Todo[]): Todo[] {
  const start = startOfTodayMs();
  return todos.map((todo) =>
    todo.repeat === "daily" &&
    todo.done &&
    typeof todo.doneAt === "number" &&
    todo.doneAt < start
      ? {
          ...todo,
          done: false,
          completed: 0,
          doneAt: undefined,
          steps: todo.steps.map((step) => ({ ...step, done: false })),
        }
      : todo,
  );
}

const COUNTDOWN_REPEATS = ["none", "weekly", "monthly", "yearly", "custom"] as const;
const COUNTDOWN_STYLES = ["classic", "wandering"] as const;

/** Normalises a countdown card style, defaulting to the classic look. */
function sanitizeCountdownStyle(raw: unknown): CountdownStyle {
  const value = (raw ?? {}) as { style?: unknown };
  return COUNTDOWN_STYLES.includes(value.style as never)
    ? (value.style as CountdownStyle)
    : "classic";
}

/**
 * Reads a countdown's recurrence, migrating the `yearly: boolean` flag used by
 * v0.6 and earlier.
 */
function sanitizeCountdownRepeat(raw: unknown): CountdownRepeat {
  const value = (raw ?? {}) as { repeat?: unknown; yearly?: unknown };
  if (COUNTDOWN_REPEATS.includes(value.repeat as never)) {
    return value.repeat as CountdownRepeat;
  }
  return value.yearly === true ? "yearly" : "none";
}

/** Keeps only well-formed `YYYY-MM-DD` -> { minutes, count } entries. */
function sanitizeFocusByDay(value: unknown): FocusByDay {
  if (!value || typeof value !== "object") return {};
  const out: FocusByDay = {};
  for (const [date, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isValidSolarDate(date) || !raw || typeof raw !== "object") continue;
    const stat = raw as Partial<DayStat>;
    const minutes = asNumber(stat.minutes, -1);
    const count = asNumber(stat.count, -1);
    if (minutes < 0 || count < 0) continue;
    if (minutes > 0 || count > 0) out[date] = { minutes, count };
  }
  return out;
}

/** Length a saved round falls back to when older data has no `duration`. */
function fallbackDuration(
  mode: TimerMode,
  timing: TimerTiming,
  settings: Partial<Settings>,
): number {
  if (timing === "stopwatch" && mode === "work") return 0;
  const minutes =
    mode === "short"
      ? asNumber(settings.shortMin, defaultSettings.shortMin)
      : mode === "long"
        ? asNumber(settings.longMin, defaultSettings.longMin)
        : asNumber(settings.workMin, defaultSettings.workMin);
  return Math.max(0, Math.round(minutes * 60));
}

/**
 * Merges whatever we read from disk with the current defaults. This keeps old
 * data files valid after new fields are introduced.
 */
export function sanitizeState(input: unknown): AppState {
  const raw = (input ?? {}) as Partial<AppState>;
  const settings = (raw.settings ?? {}) as Partial<Settings>;
  const timer = (raw.timer ?? {}) as Partial<TimerState>;

  const timerMode: TimerMode =
    timer.mode === "work" || timer.mode === "short" || timer.mode === "long"
      ? timer.mode
      : defaultTimer.mode;
  const timerTiming: TimerTiming =
    timer.timing === "stopwatch" && timerMode === "work" ? "stopwatch" : "countdown";
  const modeDuration = fallbackDuration(timerMode, timerTiming, settings);

  const tags = Array.isArray(raw.tags) ? uniqueById(raw.tags.filter(isTag)) : defaultTags;
  const knownTagIds = new Set(tags.map((t) => t.id));

  const todos = rolloverRepeats(
    uniqueById((Array.isArray(raw.todos) ? raw.todos : []).filter(isTodo)).map((todo) => ({
      id: todo.id,
      title: todo.title,
      done: asBool(todo.done, false),
      estimate: Math.min(12, Math.max(1, Math.round(asNumber(todo.estimate, 1)))),
      completed: Math.max(0, Math.round(asNumber(todo.completed, 0))),
      priority: todo.priority === 0 || todo.priority === 1 || todo.priority === 2 ? todo.priority : 1,
      tags: Array.isArray(todo.tags)
        ? todo.tags.filter((id): id is string => typeof id === "string" && knownTagIds.has(id))
        : [],
      steps: sanitizeSteps(todo.steps),
      repeat: todo.repeat === "daily" ? ("daily" as const) : ("none" as const),
      focusMinutes: Math.max(0, Math.round(asNumber(todo.focusMinutes, 0))),
      createdAt: asNumber(todo.createdAt, 0),
      doneAt: typeof todo.doneAt === "number" && Number.isFinite(todo.doneAt) ? todo.doneAt : undefined,
    })),
  );

  const focusByDay = sanitizeFocusByDay(raw.focusByDay);

  // A free-form accent only makes sense together with a parseable colour; every
  // other combination falls back to a built-in scheme so the tokens stay valid.
  const customAccent =
    typeof settings.customAccent === "string" ? normalizeHex(settings.customAccent) : null;
  const accent: Accent =
    settings.accent === "custom" && customAccent
      ? "custom"
      : ACCENTS.includes(settings.accent as Accent) && settings.accent !== "custom"
        ? (settings.accent as Accent)
        : defaultSettings.accent;
  const customNoise =
    typeof settings.customNoise === "string" && settings.customNoise.trim()
      ? settings.customNoise
      : null;

  // v0.3 and earlier only tracked a per-day counter in the timer state; fold it
  // into the new history so the numbers stay consistent after upgrading.
  const legacyToday = asNumber((timer as { today?: unknown }).today, 0);
  const legacyKey = (timer as { todayKey?: unknown }).todayKey;
  if (legacyToday > 0 && typeof legacyKey === "string" && !focusByDay[legacyKey]) {
    focusByDay[legacyKey] = {
      minutes: legacyToday * asNumber(settings.workMin, defaultSettings.workMin),
      count: legacyToday,
    };
  }

  const merged: AppState = {
    todos,
    tags,
    countdowns: uniqueById(
      (Array.isArray(raw.countdowns) ? raw.countdowns : []).filter(isCountdown),
    ).map((entry) => {
      const repeat = sanitizeCountdownRepeat(entry);
      const calendar: CountdownCalendar = entry.calendar === "lunar" ? "lunar" : "solar";
      const leapMonth = calendar === "lunar" && entry.leapMonth === true;
      // Lunar events only support one-off and yearly recurrence.
      const safeRepeat =
        calendar === "lunar" && repeat !== "none" && repeat !== "yearly" ? "yearly" : repeat;
      const intervalDays = Math.round(
        Math.min(MAX_INTERVAL_DAYS, Math.max(MIN_INTERVAL_DAYS, asNumber(entry.intervalDays, 1))),
      );
      const style = sanitizeCountdownStyle(entry);
      const subtitleEn =
        typeof entry.subtitleEn === "string" && entry.subtitleEn.trim()
          ? entry.subtitleEn.trim()
          : undefined;
      return {
        id: entry.id,
        title: entry.title,
        date: entry.date,
        color: typeof entry.color === "string" ? entry.color : TAG_COLORS[0],
        note: typeof entry.note === "string" ? entry.note : undefined,
        pinned: asBool(entry.pinned, false),
        repeat: safeRepeat,
        intervalDays,
        style,
        subtitleEn,
        calendar,
        leapMonth,
        widgetPos: asPoint(entry.widgetPos) ?? undefined,
        order: Number.isFinite(entry.order) ? entry.order : undefined,
        createdAt: asNumber(entry.createdAt, 0),
      };
    }),
    settings: {
      workMin: clampMinutes(settings.workMin, MINUTES_RANGE.work, defaultSettings.workMin),
      shortMin: clampMinutes(settings.shortMin, MINUTES_RANGE.short, defaultSettings.shortMin),
      longMin: clampMinutes(settings.longMin, MINUTES_RANGE.long, defaultSettings.longMin),
      presetValues: sanitizePresets(settings.presetValues),
      longEvery: Math.min(8, Math.max(2, Math.round(asNumber(settings.longEvery, defaultSettings.longEvery)))),
      dailyGoalMin: Math.min(
        720,
        Math.max(0, asNumber(settings.dailyGoalMin, defaultSettings.dailyGoalMin)),
      ),
      weeklyGoalMin: Math.min(
        5040,
        Math.max(0, asNumber(settings.weeklyGoalMin, defaultSettings.weeklyGoalMin)),
      ),
      autoStart: asBool(settings.autoStart, defaultSettings.autoStart),
      sound: asBool(settings.sound, defaultSettings.sound),
      notify: asBool(settings.notify, defaultSettings.notify),
      widgetAlwaysOnTop: asBool(settings.widgetAlwaysOnTop, defaultSettings.widgetAlwaysOnTop),
      widgetOpacity: Math.min(1, Math.max(0, asNumber(settings.widgetOpacity, defaultSettings.widgetOpacity))),
      countdownWidgetOpacity: Math.min(
        1,
        Math.max(
          0,
          asNumber(settings.countdownWidgetOpacity, defaultSettings.countdownWidgetOpacity),
        ),
      ),
      widgetSize:
        settings.widgetSize === "small" ||
        settings.widgetSize === "medium" ||
        settings.widgetSize === "large"
          ? settings.widgetSize
          : defaultSettings.widgetSize,
      widgetSkin: WIDGET_SKINS.includes(settings.widgetSkin as never)
        ? (settings.widgetSkin as Settings["widgetSkin"])
        : defaultSettings.widgetSkin,
      widgetBackground: asImage(settings.widgetBackground),
      widgetBackgroundDim: Math.min(
        0.8,
        Math.max(0, asNumber(settings.widgetBackgroundDim, defaultSettings.widgetBackgroundDim)),
      ),
      widgetShow: sanitizeWidgetShow(settings.widgetShow),
      widgetLocked: asBool(settings.widgetLocked, defaultSettings.widgetLocked),
      widgetPos: asPoint(settings.widgetPos),
      noise: mapLegacyNoiseType(settings.noise, customNoise),
      customNoise,
      focusDnd: asBool(settings.focusDnd, defaultSettings.focusDnd),
      noiseVolume: Math.min(1, Math.max(0, asNumber(settings.noiseVolume, defaultSettings.noiseVolume))),
      noiseTone: Math.min(1, Math.max(0, asNumber(settings.noiseTone, defaultSettings.noiseTone))),
      noiseBass: Math.min(12, Math.max(-12, asNumber(settings.noiseBass, defaultSettings.noiseBass))),
      trayCountdown: asBool(settings.trayCountdown, defaultSettings.trayCountdown),
      hotkey: typeof settings.hotkey === "string" ? settings.hotkey : defaultSettings.hotkey,
      autoLaunch: asBool(settings.autoLaunch, defaultSettings.autoLaunch),
      closeToTray: asBool(settings.closeToTray, defaultSettings.closeToTray),
      accent,
      customAccent,
      themeStyle: GIFT_THEMES.includes(settings.themeStyle as GiftTheme)
        ? (settings.themeStyle as GiftTheme)
        : defaultSettings.themeStyle,
      theme:
        settings.theme === "light" || settings.theme === "dark" || settings.theme === "system"
          ? settings.theme
          : defaultSettings.theme,
      enableBirthdayBadge: asBool(
        settings.enableBirthdayBadge,
        defaultSettings.enableBirthdayBadge,
      ),
      birthdayGuideVersion: Math.max(0, Math.round(asNumber(settings.birthdayGuideVersion, 0))),
      appBackground: asImage(settings.appBackground),
    },
    timer: {
      mode: timerMode,
      timing: timerTiming,
      duration: Math.max(0, asNumber(timer.duration, modeDuration)),
      running: asBool(timer.running, false),
      endAt: typeof timer.endAt === "number" && Number.isFinite(timer.endAt) ? timer.endAt : null,
      remaining: Math.max(0, asNumber(timer.remaining, modeDuration)),
      startedAt:
        timerTiming === "stopwatch" && typeof timer.startedAt === "number" && Number.isFinite(timer.startedAt)
          ? timer.startedAt
          : null,
      round: Math.max(0, Math.round(asNumber(timer.round, 0))),
      activeTodoId: typeof timer.activeTodoId === "string" ? timer.activeTodoId : null,
    },
    focusByDay,
  };

  if (merged.timer.timing === "countdown" && merged.timer.duration <= 0) {
    const safeDuration = fallbackDuration(timerMode, timerTiming, merged.settings);
    merged.timer.running = false;
    merged.timer.duration = safeDuration;
    merged.timer.remaining = safeDuration;
  }
  if (
    merged.timer.running &&
    ((merged.timer.timing === "countdown" && merged.timer.endAt === null) ||
      (merged.timer.timing === "stopwatch" && merged.timer.startedAt === null))
  ) {
    merged.timer.running = false;
  }
  if (!merged.timer.running) merged.timer.endAt = null;
  if (!merged.timer.running) merged.timer.startedAt = null;

  return merged;
}

export const uid = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

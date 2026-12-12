export type ThemeMode = "light" | "dark" | "system";

export type TimerMode = "work" | "short" | "long";

/** How a focus round is measured. Breaks always use the countdown. */
export type TimerTiming = "countdown" | "stopwatch";

/** Preset sizes for the detached desktop widget window. */
export type WidgetSize = "small" | "medium" | "large";

/** Accent colour scheme applied across the whole UI; `custom` uses `customAccent`. */
export type Accent = "tomato" | "ocean" | "violet" | "forest" | "orange" | "custom";

/** 礼物版主题风格：无 / 瑜白 / 刘橘 / 流紫 / 柳绿。 */
export type GiftTheme = "none" | "jade" | "orange" | "violet" | "forest";

/** Appearance variants for the detached desktop widget. */
export type WidgetSkin = "glass" | "solid" | "outline" | "ghost";

/** Ambient sound played while the timer runs. All built-ins are synthesised. */
export type NoiseType =
  | "off"
  | "light_rain"
  | "medium_rain"
  | "heavy_rain"
  | "campfire"
  | "forest"
  | "classroom"
  | "library"
  | "custom";

/** How often a todo repeats after being completed. */
export type RepeatMode = "none" | "daily";

/** Recurrence of a countdown event. */
export type CountdownRepeat = "none" | "weekly" | "monthly" | "yearly" | "custom";

/** Visual treatment of a countdown card. */
export type CountdownStyle = "classic" | "wandering";

/** Whether a countdown date is interpreted as Gregorian or Chinese lunar. */
export type CountdownCalendar = "solar" | "lunar";

/** Logical (DPI independent) screen position. */
export interface Point {
  x: number;
  y: number;
}

/** A user defined label that can be attached to todos. */
export interface Tag {
  id: string;
  name: string;
  color: string;
}

/** Focused time recorded for a single calendar day. */
export interface DayStat {
  minutes: number;
  count: number;
}

/** A single checklist item inside a todo, used to break work into steps. */
export interface SubStep {
  id: string;
  title: string;
  done: boolean;
}

/** Which blocks the detached desktop widget renders. */
export interface WidgetContent {
  /** Circular progress ring; when off the clock is shown as plain text. */
  ring: boolean;
  /** Today's finished pomodoro count. */
  today: boolean;
  /** Pinned (or nearest) countdown. */
  countdown: boolean;
  /** The next unfinished todo. */
  todo: boolean;
}

/** `YYYY-MM-DD` -> focused time for that day. */
export type FocusByDay = Record<string, DayStat>;

export interface Todo {
  id: string;
  title: string;
  done: boolean;
  /** Planned number of pomodoros. */
  estimate: number;
  /** Pomodoros actually finished for this task. */
  completed: number;
  /** 0 = low, 1 = normal, 2 = high */
  priority: 0 | 1 | 2;
  /** Ids of the tags attached to this task. */
  tags: string[];
  /** Optional checklist breaking the task into smaller steps. */
  steps: SubStep[];
  /** Whether the task reopens automatically on the next day. */
  repeat: RepeatMode;
  /** Minutes of focus actually spent on this task. */
  focusMinutes: number;
  createdAt: number;
  doneAt?: number;
}

export interface Countdown {
  id: string;
  title: string;
  /** Target date, `YYYY-MM-DD`. */
  date: string;
  color: string;
  note?: string;
  /** Pinned events float to the top and are shown on the widget. */
  pinned: boolean;
  /** How the event recurs after its date has passed. */
  repeat: CountdownRepeat;
  /** Days between occurrences, only used when `repeat` is `custom`. */
  intervalDays?: number;
  /** Card look; `wandering` renders the sci-fi poster treatment. */
  style: CountdownStyle;
  /** Whether `date` is Gregorian or Chinese lunar. */
  calendar?: CountdownCalendar;
  /** Set when the event falls in a leap lunar month. */
  leapMonth?: boolean;
  /** Optional upper-case English line shown on the `wandering` card. */
  subtitleEn?: string;
  /** Last known position of this countdown's desktop widget (logical px). */
  widgetPos?: Point;
  /** Manual position inside its pinned / unpinned group; lower comes first. */
  order?: number;
  createdAt: number;
}

export interface TimerPresetValues {
  workMin: number;
  shortMin: number;
  longMin: number;
}

export type PresetId = "classic" | "deep" | "sprint";

export interface Settings {
  workMin: number;
  shortMin: number;
  longMin: number;
  /** Remembered numbers behind each quick preset; edits survive chip switching. */
  presetValues: Record<PresetId, TimerPresetValues>;
  /** Take a long break after every N finished pomodoros. */
  longEvery: number;
  /** Daily / weekly focus goals in minutes; 0 disables the goal. */
  dailyGoalMin: number;
  weeklyGoalMin: number;
  autoStart: boolean;
  sound: boolean;
  notify: boolean;
  widgetAlwaysOnTop: boolean;
  /** Widget panel opacity, 0 – 1. */
  widgetOpacity: number;
  /** Panel opacity of each pinned countdown widget, 0 – 1. */
  countdownWidgetOpacity: number;
  widgetSize: WidgetSize;
  /** Widget visual style. */
  widgetSkin: WidgetSkin;
  /** Data URL of a custom widget background photo, `null` for none. */
  widgetBackground: string | null;
  /** Darkening scrim drawn over the photo so labels stay readable, 0 – 0.8. */
  widgetBackgroundDim: number;
  /** Which blocks the widget renders. */
  widgetShow: WidgetContent;
  /** Lock the widget so it can no longer be dragged by accident. */
  widgetLocked: boolean;
  /** Last known widget position, restored on next launch. */
  widgetPos: Point | null;
  /** Ambient sound played while the timer runs. */
  noise: NoiseType;
  /** Path to a user-picked local audio file, used when `noise` is `custom`. */
  customNoise: string | null;
  /** Silence FocusDay's own alerts while a work session is running. */
  focusDnd: boolean;
  /** Noise volume, 0 – 1. */
  noiseVolume: number;
  /** EQ: low-pass cutoff as 0 (deep, 200Hz) – 1 (bright, 16kHz). */
  noiseTone: number;
  /** EQ: low-shelf gain in dB, -12 – +12. */
  noiseBass: number;
  /** Show the live countdown in the tray tooltip. */
  trayCountdown: boolean;
  /**
   * Global shortcut accelerator used to toggle the main window.
   * An empty string disables the shortcut.
   */
  hotkey: string;
  /** Launch FocusDay automatically when Windows starts. */
  autoLaunch: boolean;
  /** Hide to the system tray instead of quitting when the window is closed. */
  closeToTray: boolean;
  theme: ThemeMode;
  accent: Accent;
  /** Hand-picked accent colour (`#rrggbb`) used when `accent` is `custom`. */
  customAccent: string | null;
  /** 礼物版主题风格；生日当天会自动改用生日主题。 */
  themeStyle: GiftTheme;
  /** 生日标识：开启后首次打开会显示欢迎引导。 */
  enableBirthdayBadge: boolean;
  /** 已看过的引导版本；低于当前版本时，升级后会再弹一次。 */
  birthdayGuideVersion: number;
  /** 主界面自定义背景图片（data URL）；为空时使用内置壁纸。 */
  appBackground: string | null;
}

export interface TimerState {
  mode: TimerMode;
  /** Countdown or open-ended stopwatch (only used by work rounds). */
  timing: TimerTiming;
  /** Seconds the current countdown round was configured for; 0 for a stopwatch. */
  duration: number;
  running: boolean;
  /** Epoch ms when the current run ends. Only meaningful while running. */
  endAt: number | null;
  /** Seconds left while paused. */
  remaining: number;
  /** Epoch ms when a stopwatch round was started/resumed. */
  startedAt: number | null;
  /** Finished work rounds inside the current cycle (0..longEvery). */
  round: number;
  activeTodoId: string | null;
}

export interface AppState {
  todos: Todo[];
  tags: Tag[];
  countdowns: Countdown[];
  settings: Settings;
  timer: TimerState;
  /** Focus history used by the stats view. */
  focusByDay: FocusByDay;
}

export type View = "pomodoro" | "todos" | "countdowns" | "stats" | "settings";

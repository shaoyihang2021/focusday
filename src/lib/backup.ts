import type { AppState } from "../types";
import { isTauri } from "./env";
import { sanitizeState } from "../store/defaults";
import { dateKey, parseDay, todayISO } from "./date";
import { lunarToSolar } from "./lunar";

const MAX_ITEMS = 10_000;
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

type RecordValue = Record<string, unknown>;

const isRecord = (value: unknown): value is RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function invalid(path: string, reason: string): never {
  throw new Error(`${path}: ${reason}`);
}

function recordAt(value: RecordValue, key: string, path: string): RecordValue {
  const nested = value[key];
  return isRecord(nested) ? nested : invalid(`${path}.${key}`, "必须是对象");
}

function arrayAt(value: RecordValue, key: string, path: string): unknown[] | undefined {
  if (!(key in value)) return undefined;
  const nested = value[key];
  if (!Array.isArray(nested)) invalid(`${path}.${key}`, "必须是数组");
  if (nested.length > MAX_ITEMS) invalid(`${path}.${key}`, `条目不能超过 ${MAX_ITEMS}`);
  return nested;
}

function requiredString(value: RecordValue, key: string, path: string): string {
  const nested = value[key];
  if (typeof nested !== "string" || !nested.trim()) invalid(`${path}.${key}`, "必须是非空字符串");
  return nested;
}

function requiredFinite(value: RecordValue, key: string, path: string): number {
  const nested = value[key];
  if (typeof nested !== "number" || !Number.isFinite(nested)) {
    invalid(`${path}.${key}`, "必须是有限数字");
  }
  return nested;
}

function requiredBoolean(value: RecordValue, key: string, path: string): void {
  if (typeof value[key] !== "boolean") invalid(`${path}.${key}`, "必须是布尔值");
}

function optionalFinite(value: RecordValue, key: string, path: string, nonnegative = false): void {
  if (!(key in value)) return;
  const nested = value[key];
  if (typeof nested !== "number" || !Number.isFinite(nested) || (nonnegative && nested < 0)) {
    invalid(`${path}.${key}`, nonnegative ? "必须是非负有限数字" : "必须是有限数字");
  }
}

function optionalBoolean(value: RecordValue, key: string, path: string): void {
  if (key in value && typeof value[key] !== "boolean") {
    invalid(`${path}.${key}`, "必须是布尔值");
  }
}

function optionalString(value: RecordValue, key: string, path: string): void {
  if (key in value && typeof value[key] !== "string") {
    invalid(`${path}.${key}`, "必须是字符串");
  }
}

function optionalEnum(
  value: RecordValue,
  key: string,
  path: string,
  allowed: readonly unknown[],
): void {
  if (key in value && !allowed.includes(value[key])) {
    invalid(`${path}.${key}`, `必须是 ${allowed.join(" / ")}`);
  }
}

function uniqueIds(items: unknown[], path: string): void {
  const ids = new Set<string>();
  items.forEach((item, index) => {
    if (!isRecord(item)) invalid(`${path}[${index}]`, "必须是对象");
    const id = requiredString(item, "id", `${path}[${index}]`);
    if (ids.has(id)) invalid(`${path}[${index}].id`, `重复 ID：${id}`);
    ids.add(id);
  });
}

function solarDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_KEY.test(value)) return false;
  return dateKey(parseDay(value)) === value;
}

function validatePoint(value: RecordValue, key: string, path: string): void {
  if (!(key in value) || value[key] == null) return;
  const point = recordAt(value, key, path);
  requiredFinite(point, "x", `${path}.${key}`);
  requiredFinite(point, "y", `${path}.${key}`);
}

function validateTags(tags: unknown[] | undefined): void {
  if (!tags) return;
  uniqueIds(tags, "tags");
  tags.forEach((tag, index) => {
    const value = tag as RecordValue;
    const path = `tags[${index}]`;
    requiredString(value, "name", path);
    const color = requiredString(value, "color", path);
    if (!HEX_COLOR.test(color)) invalid(`${path}.color`, "必须是 #RRGGBB 颜色");
  });
}

function validateTodos(todos: unknown[] | undefined): void {
  if (!todos) return;
  uniqueIds(todos, "todos");
  todos.forEach((todo, index) => {
    const value = todo as RecordValue;
    const path = `todos[${index}]`;
    requiredString(value, "title", path);
    requiredBoolean(value, "done", path);
    requiredFinite(value, "createdAt", path);
    optionalFinite(value, "estimate", path, true);
    optionalFinite(value, "completed", path, true);
    optionalFinite(value, "focusMinutes", path, true);
    optionalFinite(value, "doneAt", path, true);
    optionalEnum(value, "priority", path, [0, 1, 2]);
    optionalEnum(value, "repeat", path, ["none", "daily"]);

    const tags = arrayAt(value, "tags", path);
    tags?.forEach((tag, tagIndex) => {
      if (typeof tag !== "string") invalid(`${path}.tags[${tagIndex}]`, "必须是标签 ID 字符串");
    });
    const steps = arrayAt(value, "steps", path);
    steps?.forEach((step, stepIndex) => {
      if (!isRecord(step)) invalid(`${path}.steps[${stepIndex}]`, "必须是对象");
      requiredString(step, "id", `${path}.steps[${stepIndex}]`);
      requiredString(step, "title", `${path}.steps[${stepIndex}]`);
      optionalBoolean(step, "done", `${path}.steps[${stepIndex}]`);
    });
  });
}

function validateCountdowns(countdowns: unknown[] | undefined): void {
  if (!countdowns) return;
  uniqueIds(countdowns, "countdowns");
  countdowns.forEach((countdown, index) => {
    const value = countdown as RecordValue;
    const path = `countdowns[${index}]`;
    requiredString(value, "title", path);
    const date = requiredString(value, "date", path);
    optionalString(value, "color", path);
    if (typeof value.color === "string" && !HEX_COLOR.test(value.color)) {
      invalid(`${path}.color`, "必须是 #RRGGBB 颜色");
    }
    optionalBoolean(value, "pinned", path);
    optionalBoolean(value, "yearly", path);
    optionalBoolean(value, "leapMonth", path);
    optionalFinite(value, "createdAt", path, true);
    optionalFinite(value, "intervalDays", path, true);
    optionalString(value, "note", path);
    optionalString(value, "subtitleEn", path);
    optionalEnum(value, "repeat", path, ["none", "weekly", "monthly", "yearly", "custom"]);
    optionalEnum(value, "style", path, ["classic", "wandering"]);
    optionalEnum(value, "calendar", path, ["solar", "lunar"]);
    validatePoint(value, "widgetPos", path);

    const match = DATE_KEY.exec(date);
    if (!match) invalid(`${path}.date`, "必须是 YYYY-MM-DD");
    const [, year, month, day] = match.map(Number);
    const valid =
      value.calendar === "lunar"
        ? lunarToSolar(year, month, day, value.leapMonth === true) !== null
        : solarDate(date);
    if (!valid) invalid(`${path}.date`, "不是有效日期");
  });
}

const SETTING_NUMBERS = [
  "workMin", "shortMin", "longMin", "longEvery", "dailyGoalMin", "weeklyGoalMin",
  "widgetOpacity", "countdownWidgetOpacity", "widgetBackgroundDim", "noiseVolume",
  "noiseTone", "noiseBass",
] as const;
const SETTING_BOOLEANS = [
  "autoStart", "sound", "notify", "widgetAlwaysOnTop", "widgetLocked", "focusDnd",
  "trayCountdown", "autoLaunch", "closeToTray",
] as const;

function validateSettings(settings: RecordValue | undefined): void {
  if (!settings) return;
  SETTING_NUMBERS.forEach((key) => optionalFinite(settings, key, "settings"));
  SETTING_BOOLEANS.forEach((key) => optionalBoolean(settings, key, "settings"));
  optionalString(settings, "hotkey", "settings");
  optionalEnum(settings, "widgetSize", "settings", ["small", "medium", "large"]);
  optionalEnum(settings, "widgetSkin", "settings", ["glass", "solid", "outline", "ghost"]);
  optionalEnum(settings, "noise", "settings", ["off", "white", "pink", "brown", "rain", "cafe"]);
  optionalEnum(settings, "accent", "settings", ["tomato", "ocean", "violet", "forest", "amber"]);
  optionalEnum(settings, "theme", "settings", ["light", "dark", "system"]);
  validatePoint(settings, "widgetPos", "settings");

  if ("widgetBackground" in settings && settings.widgetBackground !== null) {
    if (
      typeof settings.widgetBackground !== "string" ||
      !settings.widgetBackground.startsWith("data:image/") ||
      settings.widgetBackground.length > 4_000_000
    ) {
      invalid("settings.widgetBackground", "必须是合法且小于 4MB 的图片 data URL");
    }
  }
  if ("widgetShow" in settings) {
    const show = recordAt(settings, "widgetShow", "settings");
    ["ring", "today", "countdown", "todo"].forEach((key) =>
      optionalBoolean(show, key, "settings.widgetShow"),
    );
  }
  if ("presetValues" in settings) {
    const presets = recordAt(settings, "presetValues", "settings");
    ["classic", "deep", "sprint"].forEach((preset) => {
      if (!(preset in presets)) return;
      const values = recordAt(presets, preset, "settings.presetValues");
      ["workMin", "shortMin", "longMin"].forEach((key) =>
        optionalFinite(values, key, `settings.presetValues.${preset}`),
      );
    });
  }
}

function validateTimer(timer: RecordValue | undefined): void {
  if (!timer) return;
  optionalEnum(timer, "mode", "timer", ["work", "short", "long"]);
  optionalEnum(timer, "timing", "timer", ["countdown", "stopwatch"]);
  ["duration", "remaining", "round", "today"].forEach((key) =>
    optionalFinite(timer, key, "timer"),
  );
  optionalBoolean(timer, "running", "timer");
  optionalString(timer, "todayKey", "timer");
  if ("activeTodoId" in timer && timer.activeTodoId !== null) {
    optionalString(timer, "activeTodoId", "timer");
  }
  for (const key of ["endAt", "startedAt"] as const) {
    if (key in timer && timer[key] !== null) optionalFinite(timer, key, "timer");
  }

  if (timer.running === true) {
    const stopwatch = timer.mode !== "short" && timer.mode !== "long" && timer.timing === "stopwatch";
    const required = stopwatch ? "startedAt" : "endAt";
    if (typeof timer[required] !== "number" || !Number.isFinite(timer[required])) {
      invalid(`timer.${required}`, "运行中的计时器必须有有效时间戳");
    }
  }
}

function validateFocusByDay(focusByDay: RecordValue | undefined): void {
  if (!focusByDay) return;
  for (const [date, stat] of Object.entries(focusByDay)) {
    if (!solarDate(date)) invalid(`focusByDay.${date}`, "不是有效日期");
    if (!isRecord(stat)) invalid(`focusByDay.${date}`, "必须是对象");
    optionalFinite(stat, "minutes", `focusByDay.${date}`, true);
    optionalFinite(stat, "count", `focusByDay.${date}`, true);
  }
}

function validateBackup(input: unknown): RecordValue {
  if (!isRecord(input)) invalid("root", "备份根节点必须是对象");
  const knownKeys = ["todos", "tags", "countdowns", "settings", "timer", "focusByDay"];
  if (!knownKeys.some((key) => key in input)) invalid("root", "不包含任何 FocusDay 数据");

  validateTags(arrayAt(input, "tags", "root"));
  validateTodos(arrayAt(input, "todos", "root"));
  validateCountdowns(arrayAt(input, "countdowns", "root"));
  if ("settings" in input) validateSettings(recordAt(input, "settings", "root"));
  if ("timer" in input) validateTimer(recordAt(input, "timer", "root"));
  if ("focusByDay" in input) validateFocusByDay(recordAt(input, "focusByDay", "root"));
  return input;
}

/** Parses and validates a backup without touching the current store. */
export function parseBackup(content: string): AppState {
  let input: unknown;
  try {
    input = JSON.parse(content);
  } catch {
    throw new Error("备份文件不是有效的 JSON");
  }
  const state = sanitizeState(validateBackup(input));
  return {
    ...state,
    // An imported wall-clock deadline must never resume in several windows.
    timer: { ...state.timer, running: false, endAt: null, startedAt: null },
  };
}

/**
 * Writes the whole app state to a user-chosen JSON file.
 * Returns the path that was written, or null when the user cancelled.
 */
export async function exportBackup(state: AppState): Promise<string | null> {
  if (!isTauri()) return null;
  const [{ save }, { invoke }] = await Promise.all([
    import("@tauri-apps/plugin-dialog"),
    import("@tauri-apps/api/core"),
  ]);

  const path = await save({
    title: "导出 FocusDay 备份",
    defaultPath: `focusday-backup-${todayISO()}.json`,
    filters: [{ name: "FocusDay 备份", extensions: ["json"] }],
  });
  if (!path) return null;

  await invoke("write_backup", { path, content: JSON.stringify(state, null, 2) });
  return path;
}

/**
 * Lets the user pick a backup file and returns the parsed, validated state.
 * Returns null when the user cancelled.
 */
export async function importBackup(): Promise<AppState | null> {
  if (!isTauri()) return null;
  const [{ open }, { invoke }] = await Promise.all([
    import("@tauri-apps/plugin-dialog"),
    import("@tauri-apps/api/core"),
  ]);

  const picked = await open({
    title: "导入 FocusDay 备份",
    multiple: false,
    filters: [{ name: "FocusDay 备份", extensions: ["json"] }],
  });
  if (!picked || typeof picked !== "string") return null;

  const content = await invoke<string>("read_backup", { path: picked });
  return parseBackup(content);
}

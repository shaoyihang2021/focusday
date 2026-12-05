import type { AppState } from "../types";
import { isTauri } from "./env";
import {
  isValidCountdownDate,
  isValidSolarDate,
  sanitizeState,
} from "../store/defaults";
import { todayISO } from "./date";

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isNullableNumber = (value: unknown): boolean => value === null || isFiniteNumber(value);
const isNullableString = (value: unknown): boolean => value === null || typeof value === "string";

function invalid(message: string): never {
  throw new Error(`备份格式无效：${message}`);
}

function required(item: JsonObject, key: string, valid: (value: unknown) => boolean, label: string) {
  if (!(key in item) || !valid(item[key])) invalid(`${label}缺少有效的 ${key}`);
}

function optional(item: JsonObject, key: string, valid: (value: unknown) => boolean, label: string) {
  if (key in item && item[key] !== undefined && !valid(item[key])) {
    invalid(`${label}的 ${key} 类型或取值无效`);
  }
}

function uniqueIds(items: unknown[], label: string): void {
  const ids = items.map((item) => (item as JsonObject).id as string);
  if (new Set(ids).size !== ids.length) invalid(`${label}包含重复 ID`);
}

function validatePoint(value: unknown): boolean {
  return isObject(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function validateSteps(value: unknown, label: string): void {
  if (!Array.isArray(value)) invalid(`${label}的 steps 必须是数组`);
  for (const [index, step] of value.entries()) {
    if (!isObject(step)) invalid(`${label}的第 ${index + 1} 个子步骤不是对象`);
    required(step, "id", (id) => typeof id === "string" && id !== "", `${label}子步骤`);
    required(step, "title", (title) => typeof title === "string", `${label}子步骤`);
    optional(step, "done", (done) => typeof done === "boolean", `${label}子步骤`);
  }
  uniqueIds(value, `${label}的子步骤`);
}

function validateTodos(value: unknown[]): void {
  for (const [index, todo] of value.entries()) {
    const label = `第 ${index + 1} 个任务`;
    if (!isObject(todo)) invalid(`${label}不是对象`);
    required(todo, "id", (id) => typeof id === "string" && id !== "", label);
    required(todo, "title", (title) => typeof title === "string", label);
    required(todo, "createdAt", isFiniteNumber, label);
    optional(todo, "done", (done) => typeof done === "boolean", label);
    optional(todo, "estimate", isFiniteNumber, label);
    optional(todo, "completed", isFiniteNumber, label);
    optional(todo, "focusMinutes", isFiniteNumber, label);
    optional(todo, "doneAt", isFiniteNumber, label);
    optional(todo, "priority", (priority) => priority === 0 || priority === 1 || priority === 2, label);
    optional(todo, "repeat", (repeat) => repeat === "none" || repeat === "daily", label);
    optional(
      todo,
      "tags",
      (tags) => Array.isArray(tags) && tags.every((id) => typeof id === "string"),
      label,
    );
    if (todo.steps !== undefined) validateSteps(todo.steps, label);
  }
  uniqueIds(value, "任务列表");
}

function validateCountdowns(value: unknown[]): void {
  for (const [index, item] of value.entries()) {
    const label = `第 ${index + 1} 个倒数日`;
    if (!isObject(item)) invalid(`${label}不是对象`);
    required(item, "id", (id) => typeof id === "string" && id !== "", label);
    required(item, "title", (title) => typeof title === "string", label);
    required(item, "createdAt", isFiniteNumber, label);
    required(
      item,
      "date",
      (date) => isValidCountdownDate(date, item.calendar, item.leapMonth),
      label,
    );
    optional(item, "calendar", (calendar) => calendar === "solar" || calendar === "lunar", label);
    optional(item, "color", (color) => typeof color === "string", label);
    optional(item, "note", (note) => typeof note === "string", label);
    optional(item, "subtitleEn", (text) => typeof text === "string", label);
    optional(item, "pinned", (pinned) => typeof pinned === "boolean", label);
    optional(item, "leapMonth", (leap) => typeof leap === "boolean", label);
    optional(
      item,
      "repeat",
      (repeat) => ["none", "weekly", "monthly", "yearly", "custom"].includes(repeat as string),
      label,
    );
    optional(item, "intervalDays", isFiniteNumber, label);
    optional(item, "style", (style) => style === "classic" || style === "wandering", label);
    optional(item, "widgetPos", validatePoint, label);
  }
  uniqueIds(value, "倒数日列表");
}

function validateSettings(settings: JsonObject): void {
  const numbers = [
    "workMin", "shortMin", "longMin", "longEvery", "dailyGoalMin", "weeklyGoalMin",
    "widgetOpacity", "countdownWidgetOpacity", "widgetBackgroundDim", "noiseVolume",
    "noiseTone", "noiseBass",
  ];
  const booleans = [
    "autoStart", "sound", "notify", "widgetAlwaysOnTop", "widgetLocked", "focusDnd",
    "trayCountdown", "autoLaunch", "closeToTray",
  ];
  for (const key of numbers) optional(settings, key, isFiniteNumber, "设置");
  for (const key of booleans) optional(settings, key, (value) => typeof value === "boolean", "设置");
  for (const key of ["hotkey"]) optional(settings, key, (value) => typeof value === "string", "设置");
  optional(settings, "widgetBackground", isNullableString, "设置");
  optional(settings, "widgetPos", (value) => value === null || validatePoint(value), "设置");
  optional(settings, "widgetSize", (value) => ["small", "medium", "large"].includes(value as string), "设置");
  optional(settings, "widgetSkin", (value) => ["glass", "solid", "outline", "ghost"].includes(value as string), "设置");
  optional(settings, "noise", (value) => ["off", "white", "pink", "brown", "rain", "cafe"].includes(value as string), "设置");
  optional(settings, "theme", (value) => ["light", "dark", "system"].includes(value as string), "设置");
  optional(settings, "accent", (value) => ["tomato", "ocean", "violet", "forest", "amber"].includes(value as string), "设置");

  if (settings.widgetShow !== undefined) {
    if (!isObject(settings.widgetShow)) invalid("设置的 widgetShow 必须是对象");
    for (const key of ["ring", "today", "countdown", "todo"]) {
      optional(settings.widgetShow, key, (value) => typeof value === "boolean", "widgetShow");
    }
  }
  if (settings.presetValues !== undefined) {
    if (!isObject(settings.presetValues)) invalid("设置的 presetValues 必须是对象");
    for (const preset of ["classic", "deep", "sprint"]) {
      const values = settings.presetValues[preset];
      if (values === undefined) continue;
      if (!isObject(values)) invalid(`预设 ${preset} 必须是对象`);
      for (const key of ["workMin", "shortMin", "longMin"]) {
        optional(values, key, isFiniteNumber, `预设 ${preset}`);
      }
    }
  }
}

function validateTimer(timer: JsonObject): void {
  optional(timer, "mode", (value) => ["work", "short", "long"].includes(value as string), "计时器");
  optional(timer, "timing", (value) => value === "countdown" || value === "stopwatch", "计时器");
  optional(timer, "running", (value) => typeof value === "boolean", "计时器");
  optional(timer, "activeTodoId", isNullableString, "计时器");
  for (const key of ["duration", "remaining", "round"]) optional(timer, key, isFiniteNumber, "计时器");
  for (const key of ["endAt", "startedAt"]) optional(timer, key, isNullableNumber, "计时器");

  const running = timer.running === true;
  const stopwatch = timer.timing === "stopwatch" && (timer.mode === undefined || timer.mode === "work");
  if (running && timer.timing === "stopwatch" && timer.mode !== undefined && timer.mode !== "work") {
    invalid("休息回合不能使用正计时");
  }
  if (running && stopwatch && !isFiniteNumber(timer.startedAt)) {
    invalid("运行中的正计时缺少 startedAt");
  }
  if (running && !stopwatch && !isFiniteNumber(timer.endAt)) {
    invalid("运行中的倒计时缺少 endAt");
  }
}

function validateBackup(input: unknown): asserts input is JsonObject {
  if (!isObject(input)) invalid("根节点必须是对象");
  for (const key of ["todos", "tags", "countdowns"]) {
    if (input[key] !== undefined && !Array.isArray(input[key])) invalid(`${key} 必须是数组`);
  }
  for (const key of ["settings", "timer", "focusByDay"]) {
    if (input[key] !== undefined && !isObject(input[key])) invalid(`${key} 必须是对象`);
  }

  if (Array.isArray(input.todos)) validateTodos(input.todos);
  if (Array.isArray(input.countdowns)) validateCountdowns(input.countdowns);
  if (Array.isArray(input.tags)) {
    for (const [index, tag] of input.tags.entries()) {
      if (!isObject(tag)) invalid(`第 ${index + 1} 个标签不是对象`);
      required(tag, "id", (id) => typeof id === "string" && id !== "", "标签");
      required(tag, "name", (name) => typeof name === "string", "标签");
      required(tag, "color", (color) => typeof color === "string", "标签");
    }
    uniqueIds(input.tags, "标签列表");
  }
  if (isObject(input.settings)) validateSettings(input.settings);
  if (isObject(input.timer)) validateTimer(input.timer);
  if (isObject(input.focusByDay)) {
    for (const [date, stat] of Object.entries(input.focusByDay)) {
      if (!isValidSolarDate(date)) invalid(`统计日期 ${date} 无效`);
      if (!isObject(stat)) invalid(`统计日期 ${date} 的内容必须是对象`);
      required(stat, "minutes", (value) => isFiniteNumber(value) && value >= 0, `统计 ${date}`);
      required(stat, "count", (value) => isFiniteNumber(value) && value >= 0, `统计 ${date}`);
    }
  }
}

/** Parses and validates a backup before it can replace application state. */
export function parseBackup(content: string): AppState {
  let input: unknown;
  try {
    input = JSON.parse(content);
  } catch {
    throw new Error("备份不是有效的 JSON 文件");
  }
  validateBackup(input);
  const state = sanitizeState(input);
  // Importing on another window must never resume a stale wall-clock deadline.
  state.timer = { ...state.timer, running: false, endAt: null, startedAt: null };
  return state;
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
 * Lets the user pick a backup file and returns the parsed, sanitized state.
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

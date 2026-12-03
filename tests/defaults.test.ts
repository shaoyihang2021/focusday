import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeState } from "../src/store/defaults.ts";

test("旧数据缺少回合时长时按当前模式补齐", () => {
  const state = sanitizeState({
    settings: { workMin: 25, shortMin: 5, longMin: 15 },
    timer: { mode: "short", timing: "countdown", remaining: 300 },
  });
  assert.equal(state.timer.duration, 300);
});

test("已保存的回合时长在重启后保留，不被当前设置覆盖", () => {
  const state = sanitizeState({
    settings: { workMin: 50, shortMin: 5, longMin: 15 },
    timer: { mode: "work", timing: "countdown", duration: 1500, remaining: 300 },
  });
  assert.equal(state.timer.duration, 1500);
});

test("缺少剩余时间时按当前模式的时长补齐", () => {
  const state = sanitizeState({
    settings: { workMin: 25, shortMin: 5, longMin: 15 },
    timer: { mode: "short", timing: "countdown" },
  });
  assert.equal(state.timer.remaining, 300);
  assert.equal(state.timer.duration, 300);
});

test("桌面小组件不透明度可以调到 0", () => {
  const state = sanitizeState({ settings: { widgetOpacity: 0 } });
  assert.equal(state.settings.widgetOpacity, 0);
});

test("倒数日小组件不透明度默认不透明，并限制在 0–1", () => {
  assert.equal(sanitizeState({ settings: {} }).settings.countdownWidgetOpacity, 1);
  assert.equal(
    sanitizeState({ settings: { countdownWidgetOpacity: -0.4 } }).settings.countdownWidgetOpacity,
    0,
  );
  assert.equal(
    sanitizeState({ settings: { countdownWidgetOpacity: 3 } }).settings.countdownWidgetOpacity,
    1,
  );
});

test("顶层时长与长休息间隔使用统一边界", () => {
  const state = sanitizeState({
    settings: { workMin: 0, shortMin: 999, longMin: -5, longEvery: 99 },
  });
  assert.equal(state.settings.workMin, 1);
  assert.equal(state.settings.shortMin, 30);
  assert.equal(state.settings.longMin, 5);
  assert.equal(state.settings.longEvery, 8);
  assert.equal(sanitizeState({ settings: { longEvery: 2.6 } }).settings.longEvery, 3);
  assert.equal(sanitizeState({ settings: { workMin: "bad" } }).settings.workMin, 25);
});

test("启动清洗隔离坏条目并保留合法任务与倒数日", () => {
  const state = sanitizeState({
    todos: [null, 3, { id: "bad" }, { id: "ok", title: "保留", done: false }],
    countdowns: [null, "bad", { id: "cd", title: "保留", date: "2027-01-01" }],
  });
  assert.equal(state.todos.length, 1);
  assert.equal(state.todos[0].id, "ok");
  assert.equal(state.countdowns.length, 1);
  assert.equal(state.countdowns[0].id, "cd");
});

test("损坏根节点不会导致启动清洗抛错", () => {
  for (const value of [null, 3, "bad", [], { settings: null, timer: [] }]) {
    const state = sanitizeState(value);
    assert.ok(state.settings);
    assert.ok(state.timer);
  }
});

test("缺少必要时间戳的运行状态恢复为暂停", () => {
  const countdown = sanitizeState({
    timer: { mode: "work", timing: "countdown", running: true, endAt: null },
  });
  assert.equal(countdown.timer.running, false);
  assert.equal(countdown.timer.endAt, null);

  const stopwatch = sanitizeState({
    timer: { mode: "work", timing: "stopwatch", running: true, startedAt: null },
  });
  assert.equal(stopwatch.timer.running, false);
  assert.equal(stopwatch.timer.startedAt, null);
});

test("旧统计迁移在重复清洗时保持幂等", () => {
  const once = sanitizeState({
    settings: { workMin: 25 },
    timer: { today: 2, todayKey: "2026-11-30" },
  });
  const twice = sanitizeState(once);
  assert.deepEqual(twice.focusByDay, once.focusByDay);
  assert.deepEqual(twice.focusByDay["2026-11-30"], { minutes: 50, count: 2 });
});

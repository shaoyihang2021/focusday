import test from "node:test";
import assert from "node:assert/strict";
import { defaultSettings, defaultTimer } from "../src/store/defaults.ts";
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
} from "../src/store/timerEngine.ts";
import { todayISO } from "../src/lib/date.ts";

const settings = { ...defaultSettings, sound: false, notify: false };
const timer = { ...defaultTimer };
const approx = (actual: number, expected: number, tolerance = 1) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}`);

test("倒计时开始写入 endAt，暂停保留秒级精度", () => {
  const paused = { ...timer, remaining: 1500, duration: 1500 };
  const started = transitionStart(paused, settings);
  assert.equal(started.running, true);
  approx(started.endAt! - Date.now(), 1500 * 1000, 1000);
  assert.equal(started.remaining, 1500);

  const running = { ...started, endAt: Date.now() + 10_000 };
  const next = transitionPause(running);
  assert.equal(next.running, false);
  assert.equal(next.endAt, null);
  approx(next.remaining, 10);
});

test("正计时开始记录 startedAt，暂停折算已用秒数", () => {
  const stopwatch = { ...timer, timing: "stopwatch" as const, remaining: 0, duration: 0 };
  const started = transitionStart(stopwatch, settings);
  assert.equal(started.running, true);
  approx(Date.now() - started.startedAt!, 0, 1);

  const running = { ...started, startedAt: Date.now() - 30_000 };
  const paused = transitionPause(running);
  assert.equal(paused.running, false);
  assert.equal(paused.startedAt, null);
  approx(paused.remaining, 30);
});

test("重置回到当前模式初始时长并清空回合", () => {
  const next = transitionReset(
    { ...timer, mode: "short", round: 3, running: true, remaining: 12 },
    settings,
  );
  assert.equal(next.running, false);
  assert.equal(next.round, 0);
  assert.equal(next.remaining, settings.shortMin * 60);
  assert.equal(next.duration, settings.shortMin * 60);
});

test("跳过在专注与短休息之间切换", () => {
  const fromWork = transitionSkip({ ...timer, mode: "work", running: true }, settings);
  assert.equal(fromWork.mode, "short");
  assert.equal(fromWork.running, false);
  assert.equal(fromWork.remaining, settings.shortMin * 60);

  const fromShort = transitionSkip({ ...timer, mode: "short" }, settings);
  assert.equal(fromShort.mode, "work");
  assert.equal(fromShort.remaining, settings.workMin * 60);
});

test("切换模式与计时方式都会同步剩余时长", () => {
  const toLong = transitionSetMode("long")({ ...timer, running: true }, settings);
  assert.equal(toLong.mode, "long");
  assert.equal(toLong.running, false);
  assert.equal(toLong.remaining, settings.longMin * 60);

  const paused = transitionSetTiming("stopwatch")({ ...timer, mode: "work" }, settings);
  assert.equal(paused.timing, "stopwatch");
  assert.equal(paused.remaining, 0);

  const runningInput = { ...timer, running: true };
  const running = transitionSetTiming("stopwatch")(runningInput, settings);
  assert.equal(running, runningInput, "运行中不切换计时方式");
});

test("正计时结束时按分钟折算，余秒单独返回", () => {
  const result = finishStopwatchTransition(
    { ...timer, timing: "stopwatch", running: false, remaining: 125, mode: "work" },
    settings,
  );
  assert.ok(result);
  assert.equal(result.minutes, 2);
  assert.equal(result.remainingMinutes, 5);
  assert.equal(result.nextTimer.mode, "short");

  assert.equal(finishStopwatchTransition({ ...timer, timing: "countdown" }, settings), null);
});

test("完成专注回合推进轮次并进入短休息", () => {
  const result = completeSessionTransition(
    { ...timer, mode: "work", running: true, duration: 1500, round: 0 },
    { ...settings, autoStart: false, longEvery: 4 },
  );
  assert.equal(result.workedMinutes, 25);
  assert.equal(result.autoStart, false);
  assert.equal(result.nextTimer.mode, "short");
  assert.equal(result.nextTimer.round, 1);
  assert.equal(result.nextTimer.running, false);
  assert.equal(result.nextTimer.remaining, 300);
});

test("达到 longEvery 后进入长休息并重置轮次", () => {
  const result = completeSessionTransition(
    { ...timer, mode: "work", duration: 1500, round: 3 },
    { ...settings, longEvery: 4 },
  );
  assert.equal(result.nextTimer.mode, "long");
  assert.equal(result.nextTimer.round, 0);
  assert.equal(result.nextTimer.remaining, settings.longMin * 60);
});

test("自动开始只在有下一阶段时长时开启", () => {
  const started = completeSessionTransition(
    { ...timer, mode: "work", duration: 1500 },
    { ...settings, autoStart: true },
  );
  assert.equal(started.autoStart, true);
  assert.equal(started.nextTimer.running, true);
  assert.ok(started.nextTimer.endAt !== null);

  const idle = completeSessionTransition(
    { ...timer, mode: "work", duration: 1500 },
    { ...settings, autoStart: true, shortMin: 0 },
  );
  assert.equal(idle.autoStart, false);
  assert.equal(idle.nextTimer.running, false);
  assert.equal(idle.nextTimer.endAt, null);
});

test("休息结束回到专注且轮次不变", () => {
  const result = completeSessionTransition(
    { ...timer, mode: "short", round: 2 },
    settings,
  );
  assert.equal(result.workedMinutes, 0);
  assert.equal(result.nextTimer.mode, "work");
  assert.equal(result.nextTimer.round, 2);
});

test("零时长专注不记账并回落到安全时长", () => {
  const result = completeSessionTransition(
    { ...timer, mode: "work", timing: "countdown", duration: 0, remaining: 0 },
    { ...settings, autoStart: true },
  );
  assert.equal(result.workedMinutes, 0);
  assert.equal(result.autoStart, false);
  assert.equal(result.nextTimer.remaining, settings.workMin * 60);
  assert.equal(result.nextTimer.running, false);
});

test("专注分钟与完成数只落到指定任务", () => {
  const todos = [
    { id: "a", title: "A", done: false, estimate: 1, completed: 0, priority: 1 as const, tags: [], steps: [], repeat: "none" as const, focusMinutes: 0, createdAt: 1 },
    { id: "b", title: "B", done: false, estimate: 1, completed: 0, priority: 1 as const, tags: [], steps: [], repeat: "none" as const, focusMinutes: 0, createdAt: 2 },
  ];
  const focused = addFocusMinutesToTodo(todos, "a", 25);
  assert.equal(focused[0].focusMinutes, 25);
  assert.equal(focused[1].focusMinutes, 0);

  const completed = incrementCompletedForTodo(focused, "b");
  assert.equal(completed[1].completed, 1);
  assert.equal(completed[0].completed, 0);

  assert.equal(addFocusMinutesToTodo(todos, null, 25), todos);
  assert.equal(addFocusMinutesToTodo(todos, "a", 0), todos);
});

test("每日专注统计累加分钟与次数", () => {
  const once = updateFocusByDay({}, 25);
  const key = todayISO();
  assert.deepEqual(once[key], { minutes: 25, count: 1 });

  const twice = updateFocusByDay(once, 30);
  assert.deepEqual(twice[key], { minutes: 55, count: 2 });
  assert.equal(updateFocusByDay(once, 0), once);
});

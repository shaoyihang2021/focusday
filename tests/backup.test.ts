import test from "node:test";
import assert from "node:assert/strict";
import { parseBackup } from "../src/lib/backup.ts";
import { defaultState } from "../src/store/defaults.ts";

const todo = {
  id: "todo-1",
  title: "保留任务",
  done: false,
  createdAt: 1,
};

const countdown = {
  id: "countdown-1",
  title: "新年",
  date: "2027-01-01",
  createdAt: 1,
};

test("当前完整备份可导入且运行中的计时器被暂停", () => {
  const state = parseBackup(JSON.stringify({
    ...defaultState,
    todos: [todo],
    countdowns: [countdown],
    timer: { mode: "work", timing: "countdown", running: true, endAt: 10_000 },
  }));
  assert.equal(state.todos[0].title, "保留任务");
  assert.equal(state.countdowns[0].title, "新年");
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
  assert.equal(state.timer.startedAt, null);
});

test("默认完整状态往返不丢字段", () => {
  const state = parseBackup(JSON.stringify(defaultState));
  assert.deepEqual(state.settings, defaultState.settings);
  assert.deepEqual(state.tags, defaultState.tags);
});

test("非 JSON 与非对象根节点会被拒绝", () => {
  assert.throws(() => parseBackup("{broken"), /有效的 JSON/);
  for (const value of [null, 3, "text", [], {}, { unknown: true }]) {
    assert.throws(() => parseBackup(JSON.stringify(value)));
  }
});

test("null 条目和错误集合类型不会导入成空数据", () => {
  assert.throws(() => parseBackup(JSON.stringify({ todos: {} })), /todos/);
  assert.throws(() => parseBackup(JSON.stringify({ settings: null })), /settings/);
  assert.throws(() => parseBackup(JSON.stringify({ countdowns: [null] })), /countdowns\[0\]/);
});

test("重复 ID 会被拒绝并指出集合", () => {
  assert.throws(
    () => parseBackup(JSON.stringify({ todos: [todo, todo] })),
    /todos\[1\]\.id.*重复 ID/,
  );
  assert.throws(
    () => parseBackup(JSON.stringify({ countdowns: [countdown, countdown] })),
    /countdowns\[1\]\.id.*重复 ID/,
  );
});

test("阳历与农历日期都经过真实日历校验", () => {
  assert.throws(
    () => parseBackup(JSON.stringify({ countdowns: [{ ...countdown, date: "2026-02-30" }] })),
    /countdowns\[0\]\.date/,
  );
  const lunar = {
    ...countdown,
    date: "2025-06-01",
    calendar: "lunar",
    leapMonth: true,
  };
  assert.equal(parseBackup(JSON.stringify({ countdowns: [lunar] })).countdowns.length, 1);
  assert.throws(
    () => parseBackup(JSON.stringify({ countdowns: [{ ...lunar, date: "2026-06-01" }] })),
    /countdowns\[0\]\.date/,
  );
});

test("非法专注统计和运行状态会被拒绝", () => {
  assert.throws(
    () => parseBackup(JSON.stringify({ focusByDay: { "2026-99-99": { minutes: 1, count: 1 } } })),
    /focusByDay/,
  );
  assert.throws(
    () => parseBackup(JSON.stringify({ focusByDay: { "2026-12-01": { minutes: -1, count: 0 } } })),
    /minutes/,
  );
  assert.throws(
    () => parseBackup(JSON.stringify({ timer: { running: true, mode: "work", timing: "countdown" } })),
    /timer\.endAt/,
  );
  assert.throws(
    () => parseBackup(JSON.stringify({ timer: { running: true, mode: "work", timing: "stopwatch" } })),
    /timer\.startedAt/,
  );
});

test("合法 v0.3 与 v0.6 备份继续迁移", () => {
  const legacyCounter = parseBackup(JSON.stringify({
    settings: { workMin: 25 },
    timer: { today: 2, todayKey: "2026-11-30" },
  }));
  assert.deepEqual(legacyCounter.focusByDay["2026-11-30"], { minutes: 50, count: 2 });

  const legacyYearly = parseBackup(JSON.stringify({
    countdowns: [{ ...countdown, yearly: true }],
  }));
  assert.equal(legacyYearly.countdowns[0].repeat, "yearly");
});

test("合法但越界的时长按统一边界归一化", () => {
  const state = parseBackup(JSON.stringify({
    settings: { workMin: 0, shortMin: 999, longMin: -2, longEvery: 99 },
  }));
  assert.equal(state.settings.workMin, 1);
  assert.equal(state.settings.shortMin, 30);
  assert.equal(state.settings.longMin, 5);
  assert.equal(state.settings.longEvery, 8);
});

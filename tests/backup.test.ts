import test from "node:test";
import assert from "node:assert/strict";
import { parseBackup } from "../src/lib/backup.ts";
import { defaultState, sanitizeState } from "../src/store/defaults.ts";

const validTodo = { id: "todo-1", title: "写测试", createdAt: 1 };
const validCountdown = {
  id: "cd-1",
  title: "纪念日",
  date: "2026-12-05",
  createdAt: 1,
};

function encode(value: unknown): string {
  return JSON.stringify(value);
}

test("当前版本完整导出可以无损通过导入校验", () => {
  const state = parseBackup(encode(defaultState));
  assert.deepEqual(state.settings, defaultState.settings);
  assert.deepEqual(state.tags, defaultState.tags);
  assert.equal(state.timer.running, false);
});

test("合法旧备份仍可导入并迁移当日计数", () => {
  const state = parseBackup(
    encode({
      todos: [validTodo],
      settings: { workMin: 50 },
      timer: { today: 2, todayKey: "2024-01-01" },
    }),
  );
  assert.equal(state.todos.length, 1);
  assert.equal(state.settings.workMin, 50);
  assert.deepEqual(state.focusByDay["2024-01-01"], { minutes: 100, count: 2 });
});

test("损坏 JSON 与非对象根节点会被拒绝", () => {
  assert.throws(() => parseBackup("{"), /JSON/);
  assert.throws(() => parseBackup("[]"), /根节点/);
  assert.throws(() => parseBackup("null"), /根节点/);
});

test("空值条目和重复 ID 会被拒绝", () => {
  assert.throws(() => parseBackup(encode({ todos: [null] })), /不是对象/);
  assert.throws(
    () => parseBackup(encode({ todos: [validTodo, validTodo] })),
    /重复 ID/,
  );
  assert.throws(
    () => parseBackup(encode({ countdowns: [validCountdown, validCountdown] })),
    /重复 ID/,
  );
});

test("不存在的阳历日期会被拒绝", () => {
  assert.throws(
    () =>
      parseBackup(
        encode({ countdowns: [{ ...validCountdown, date: "2025-02-29" }] }),
      ),
    /date/,
  );
});

test("农历日期与闰月按真实历法校验", () => {
  const leap = parseBackup(
    encode({
      countdowns: [
        { ...validCountdown, date: "2025-06-01", calendar: "lunar", leapMonth: true },
      ],
    }),
  );
  assert.equal(leap.countdowns[0]?.date, "2025-06-01");
  assert.throws(
    () =>
      parseBackup(
        encode({
          countdowns: [
            { ...validCountdown, date: "2026-06-01", calendar: "lunar", leapMonth: true },
          ],
        }),
      ),
    /date/,
  );
});

test("运行中的倒计时缺少 endAt 时拒绝导入", () => {
  assert.throws(
    () =>
      parseBackup(
        encode({ timer: { mode: "work", timing: "countdown", running: true } }),
      ),
    /endAt/,
  );
});

test("合法运行状态导入后统一暂停", () => {
  const state = parseBackup(
    encode({
      timer: {
        mode: "work",
        timing: "countdown",
        running: true,
        endAt: Date.now() + 60_000,
        duration: 1500,
        remaining: 1500,
      },
    }),
  );
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
  assert.equal(state.timer.startedAt, null);
});

test("零时长与非法统计不能绕过导入校验", () => {
  const state = parseBackup(encode({ settings: { workMin: 0, shortMin: -2, longEvery: 99 } }));
  assert.equal(state.settings.workMin, 1);
  assert.equal(state.settings.shortMin, 1);
  assert.equal(state.settings.longEvery, 8);
  assert.throws(
    () => parseBackup(encode({ focusByDay: { "2026-12-05": { minutes: -1, count: 1 } } })),
    /minutes/,
  );
});

test("启动清洗丢弃坏条目、保留首个重复 ID 并暂停残缺计时器", () => {
  const state = sanitizeState({
    todos: [null, validTodo, { ...validTodo, title: "重复项" }],
    countdowns: [{ id: "bad", title: "坏数据", date: null, createdAt: 1 }],
    timer: { mode: "work", timing: "countdown", running: true, duration: 1500 },
  });
  assert.equal(state.todos.length, 1);
  assert.equal(state.todos[0]?.title, "写测试");
  assert.equal(state.countdowns.length, 0);
  assert.equal(state.timer.running, false);
});

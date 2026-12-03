import test from "node:test";
import assert from "node:assert/strict";
import { defaultSettings, defaultTimer } from "../src/store/defaults.ts";
import { useAppStore, startEngine } from "../src/store/useAppStore.ts";

function resetTimer(timer, settings = {}) {
  useAppStore.setState({
    todos: [],
    countdowns: [],
    focusByDay: {},
    settings: { ...defaultSettings, sound: false, notify: false, ...settings },
    timer: { ...defaultTimer, ...timer },
  });
}

test("零时长工作回合不记统计并停止自动循环", () => {
  resetTimer(
    { mode: "work", running: true, endAt: 0, duration: 0, remaining: 0, round: 0 },
    { workMin: 0, shortMin: 0, autoStart: true },
  );
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.deepEqual(state.focusByDay, {});
  assert.equal(state.timer.round, 0);
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
  assert.equal(state.timer.mode, "short");
});

test("引擎反复 tick 也不会重复结算零时长回合", () => {
  resetTimer(
    { mode: "work", running: true, endAt: Date.now() - 1000, duration: 0, remaining: 0, round: 0 },
    { workMin: 0, shortMin: 0, autoStart: true },
  );
  const previousWindow = globalThis.window;
  let tick;
  globalThis.window = {
    setInterval: (callback) => {
      tick = callback;
      return 1;
    },
    clearInterval: () => {},
  };
  try {
    const stop = startEngine();
    for (let index = 0; index < 20; index += 1) tick();
    stop();
    const state = useAppStore.getState();
    assert.equal(state.timer.mode, "short");
    assert.equal(state.timer.running, false);
    assert.equal(state.timer.round, 0);
    assert.deepEqual(state.focusByDay, {});
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("零时长休息不会自动武装零时长工作", () => {
  resetTimer(
    { mode: "short", running: true, endAt: 0, duration: 0, remaining: 0 },
    { workMin: 0, autoStart: true },
  );
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.mode, "work");
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
  assert.deepEqual(state.focusByDay, {});
});

test("暂停的零时长回合不能开始", () => {
  resetTimer(
    { mode: "work", running: false, endAt: null, duration: 0, remaining: 0 },
    { workMin: 0 },
  );
  useAppStore.getState().start();
  assert.equal(useAppStore.getState().timer.running, false);
  assert.equal(useAppStore.getState().timer.endAt, null);
});

test("正常回合仍只记一次并自动开始休息", () => {
  resetTimer(
    { mode: "work", running: true, endAt: 0, duration: 60, remaining: 60, round: 0 },
    { workMin: 1, shortMin: 1, autoStart: true },
  );
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(Object.values(state.focusByDay)[0].minutes, 1);
  assert.equal(Object.values(state.focusByDay)[0].count, 1);
  assert.equal(state.timer.round, 1);
  assert.equal(state.timer.mode, "short");
  assert.equal(state.timer.running, true);
  assert.ok(state.timer.endAt > Date.now());
});

test("关闭自动开始时正常回合保持暂停", () => {
  resetTimer(
    { mode: "work", running: true, endAt: 0, duration: 60, remaining: 60 },
    { workMin: 1, shortMin: 1, autoStart: false },
  );
  useAppStore.getState().completeSession();
  assert.equal(useAppStore.getState().timer.running, false);
  assert.equal(useAppStore.getState().timer.endAt, null);
});

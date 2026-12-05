import test from "node:test";
import assert from "node:assert/strict";
import { useAppStore } from "../src/store/useAppStore.ts";
import { defaultSettings, defaultTimer } from "../src/store/defaults.ts";

function resetStore(settingsPatch = {}, timerPatch = {}) {
  useAppStore.setState({
    todos: [],
    tags: [],
    countdowns: [],
    settings: { ...defaultSettings, sound: false, notify: false, ...settingsPatch },
    timer: { ...defaultTimer, ...timerPatch },
    focusByDay: {},
  });
}

test("零时长工作不增加番茄、统计或任务完成数", () => {
  resetStore(
    { autoStart: true },
    {
      mode: "work",
      timing: "countdown",
      running: true,
      duration: 0,
      remaining: 0,
      endAt: Date.now() - 1,
      activeTodoId: "todo-1",
    },
  );
  useAppStore.setState({
    todos: [
      {
        id: "todo-1",
        title: "任务",
        done: false,
        estimate: 1,
        completed: 0,
        priority: 1,
        tags: [],
        steps: [],
        repeat: "none",
        focusMinutes: 0,
        createdAt: 1,
      },
    ],
  });
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.running, false);
  assert.equal(state.todos[0]?.completed, 0);
  assert.deepEqual(state.focusByDay, {});
});

test("下一阶段时长为零时禁止自动开始", () => {
  resetStore(
    { autoStart: true, shortMin: 0 },
    { mode: "work", timing: "countdown", running: true, duration: 1500, endAt: Date.now() - 1 },
  );
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.mode, "short");
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
});

test("正常时长与自动开始行为保持不变", () => {
  resetStore(
    { autoStart: true },
    { mode: "work", timing: "countdown", running: true, duration: 1500, endAt: Date.now() - 1 },
  );
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.mode, "short");
  assert.equal(state.timer.running, true);
  assert.equal(state.timer.duration, 300);
  assert.ok(state.timer.endAt !== null);
});

test("零时长计时器不能手动开始", () => {
  resetStore(
    { workMin: 0 },
    { mode: "work", timing: "countdown", running: false, duration: 0, remaining: 0 },
  );
  useAppStore.getState().start();
  assert.equal(useAppStore.getState().timer.running, false);
});

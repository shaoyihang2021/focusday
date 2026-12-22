import test from "node:test";
import assert from "node:assert/strict";
import { resolveBootState, useAppStore } from "../src/store/useAppStore.ts";
import { defaultSettings, defaultTimer } from "../src/store/defaults.ts";
import { durationFor } from "../src/lib/timer.ts";

// The store applies theme / accent to the DOM when settings change; the test
// runner has no document, so provide the minimal surface it touches.
(globalThis as { document?: unknown }).document ??= {
  documentElement: {
    classList: { toggle() {} },
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
  },
};

function resetStore(settingsPatch = {}, timerPatch = {}) {
  useAppStore.setState({
    todos: [], tags: [], countdowns: [],
    settings: { ...defaultSettings, sound: false, notify: false, ...settingsPatch },
    timer: { ...defaultTimer, ...timerPatch },
    focusByDay: {},
  });
}

test("零时长工作不增加番茄、统计或任务完成数", () => {
  resetStore({ autoStart: true }, { mode: "work", timing: "countdown", running: true, duration: 0, remaining: 0, endAt: Date.now() - 1, activeTodoId: "todo-1" });
  useAppStore.setState({ todos: [{ id: "todo-1", title: "任务", done: false, estimate: 1, completed: 0, priority: 1, tags: [], steps: [], repeat: "none", focusMinutes: 0, createdAt: 1 }] });
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.running, false);
  assert.equal(state.todos[0]?.completed, 0);
  assert.deepEqual(state.focusByDay, {});
});

test("下一阶段时长为零时禁止自动开始", () => {
  resetStore({ autoStart: true, shortMin: 0 }, { mode: "work", timing: "countdown", running: true, duration: 1500, endAt: Date.now() - 1 });
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.mode, "short");
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
});

test("正常时长与自动开始行为保持不变", () => {
  resetStore({ autoStart: true }, { mode: "work", timing: "countdown", running: true, duration: 1500, endAt: Date.now() - 1 });
  useAppStore.getState().completeSession();
  const state = useAppStore.getState();
  assert.equal(state.timer.mode, "short");
  assert.equal(state.timer.running, true);
  assert.equal(state.timer.duration, 300);
  assert.ok(state.timer.endAt !== null);
});

test("零时长计时器不能手动开始", () => {
  resetStore({ workMin: 0 }, { mode: "work", timing: "countdown", running: false, duration: 0, remaining: 0 });
  useAppStore.getState().start();
  assert.equal(useAppStore.getState().timer.running, false);
});

test("番茄钟页改时长不写回预设", () => {
  resetStore();
  useAppStore.getState().updateSettings({ workMin: 30 }, { rememberPreset: false });
  const { settings } = useAppStore.getState();
  assert.equal(settings.workMin, 30);
  assert.equal(settings.presetValues.classic.workMin, 25);
});

test("设置页改时长仍写回预设", () => {
  resetStore();
  useAppStore.getState().updateSettings({ workMin: 30 });
  const { settings } = useAppStore.getState();
  assert.equal(settings.workMin, 30);
  assert.equal(settings.presetValues.classic.workMin, 30);
});

test("重置同时清空回合进度", () => {
  resetStore({}, { mode: "work", timing: "countdown", running: true, round: 2 });
  useAppStore.getState().resetTimer();
  const { timer, settings } = useAppStore.getState();
  assert.equal(timer.round, 0);
  assert.equal(timer.running, false);
  assert.equal(timer.remaining, durationFor(timer.mode, settings));
  assert.equal(timer.remaining, 1500);
});

test("setCountdownOrder 按传入顺序写入 order", () => {
  resetStore();
  useAppStore.setState({
    countdowns: [
      { id: "a", title: "A", date: "2030-01-01", color: "#000000", pinned: false, repeat: "none", style: "classic", createdAt: 1 },
      { id: "b", title: "B", date: "2030-01-02", color: "#000000", pinned: false, repeat: "none", style: "classic", createdAt: 2 },
    ],
  });
  useAppStore.getState().setCountdownOrder(["b", "a"]);
  const { countdowns } = useAppStore.getState();
  assert.equal(countdowns.find((c) => c.id === "b")?.order, 0);
  assert.equal(countdowns.find((c) => c.id === "a")?.order, 1);
});

test("resetPresets 恢复工厂预设并同步当前时长", () => {
  resetStore();
  useAppStore.getState().updateSettings({ workMin: 40 }); // 写回 classic 预设
  assert.equal(useAppStore.getState().settings.presetValues.classic.workMin, 40);
  useAppStore.getState().resetPresets();
  const { settings } = useAppStore.getState();
  assert.equal(settings.presetValues.classic.workMin, 25);
  assert.equal(settings.presetValues.deep.workMin, 50);
  assert.equal(settings.presetValues.sprint.workMin, 15);
  assert.equal(settings.workMin, 25); // classic 为当前预设，时长同步
});

test("主窗口重新启动会取消上次倒计时并回到初始时长", () => {
  const state = resolveBootState(
    {
      settings: { ...defaultSettings, workMin: 25 },
      timer: {
        mode: "work",
        timing: "countdown",
        running: true,
        duration: 1500,
        remaining: 420,
        endAt: Date.now() + 420_000,
        round: 2,
      },
    },
    true,
  );
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.endAt, null);
  assert.equal(state.timer.startedAt, null);
  assert.equal(state.timer.remaining, 1500);
  assert.equal(state.timer.duration, 1500);
  assert.equal(state.timer.round, 0);
});

test("主窗口重新启动会取消上次正计时", () => {
  const state = resolveBootState(
    {
      timer: {
        mode: "work",
        timing: "stopwatch",
        running: true,
        duration: 0,
        remaining: 120,
        startedAt: Date.now() - 120_000,
      },
    },
    true,
  );
  assert.equal(state.timer.running, false);
  assert.equal(state.timer.startedAt, null);
  assert.equal(state.timer.remaining, 0);
});

test("小组件窗口启动保留共享计时状态", () => {
  const endAt = Date.now() + 420_000;
  const state = resolveBootState(
    {
      timer: {
        mode: "work",
        timing: "countdown",
        running: true,
        duration: 1500,
        remaining: 420,
        endAt,
      },
    },
    false,
  );
  assert.equal(state.timer.running, true);
  assert.equal(state.timer.endAt, endAt);
  assert.equal(state.timer.remaining, 420);
});

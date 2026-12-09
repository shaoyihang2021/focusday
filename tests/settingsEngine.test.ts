import test from "node:test";
import assert from "node:assert/strict";
import { defaultSettings, defaultTimer } from "../src/store/defaults.ts";
import {
  computeAppliedPreset,
  computeResetPresets,
  computeUpdatedSettings,
} from "../src/store/settingsEngine.ts";

const settings = { ...defaultSettings, sound: false, notify: false };
const timer = { ...defaultTimer };

test("设置页改时长会写回当前预设", () => {
  const { nextSettings } = computeUpdatedSettings(settings, timer, { workMin: 30 });
  assert.equal(nextSettings.workMin, 30);
  assert.equal(nextSettings.presetValues.classic.workMin, 30);
  assert.equal(nextSettings.presetValues.deep.workMin, 50);
});

test("番茄钟页显式关闭记忆时不改预设", () => {
  const { nextSettings } = computeUpdatedSettings(
    settings,
    timer,
    { workMin: 30 },
    { rememberPreset: false },
  );
  assert.equal(nextSettings.workMin, 30);
  assert.equal(nextSettings.presetValues.classic.workMin, 25);
});

test("修改当前模式时长会重对齐暂停的计时器", () => {
  const paused = { ...timer, mode: "work", running: false, remaining: 1500, duration: 1500 };
  const { nextTimer } = computeUpdatedSettings(settings, paused, { workMin: 30 });
  assert.equal(nextTimer.remaining, 30 * 60);
  assert.equal(nextTimer.duration, 30 * 60);
});

test("运行中或修改其它模式时不重对齐", () => {
  const running = { ...timer, mode: "work", running: true, remaining: 500, duration: 1500 };
  const unchanged = computeUpdatedSettings(settings, running, { workMin: 30 });
  assert.equal(unchanged.nextTimer, running);

  const pausedWork = { ...timer, mode: "work", running: false, remaining: 1500, duration: 1500 };
  const otherMode = computeUpdatedSettings(settings, pausedWork, { longMin: 30 });
  assert.equal(otherMode.nextTimer, pausedWork);
});

test("正计时专注不因改时长而重对齐", () => {
  const stopwatch = { ...timer, mode: "work", timing: "stopwatch" as const, remaining: 90, duration: 0 };
  const { nextTimer } = computeUpdatedSettings(settings, stopwatch, { workMin: 30 });
  assert.equal(nextTimer, stopwatch);
});

test("开启通知时要求申请权限", () => {
  assert.equal(computeUpdatedSettings(settings, timer, { notify: true }).shouldRequestNotifyPerm, true);
  assert.equal(computeUpdatedSettings(settings, timer, { notify: false }).shouldRequestNotifyPerm, false);
  assert.equal(computeUpdatedSettings(settings, timer, { workMin: 30 }).shouldRequestNotifyPerm, false);
});

test("套用预设写入三条时长并重对齐当前模式", () => {
  const paused = { ...timer, mode: "work", running: false, remaining: 1500, duration: 1500 };
  const { nextSettings, nextTimer } = computeAppliedPreset(settings, paused, "deep");
  assert.equal(nextSettings.workMin, 50);
  assert.equal(nextSettings.shortMin, 10);
  assert.equal(nextSettings.longMin, 20);
  assert.equal(nextTimer.remaining, 50 * 60);
  assert.equal(nextTimer.duration, 50 * 60);
});

test("套用与当前时长相同的预设不会改动计时器", () => {
  const paused = { ...timer, mode: "work", running: false, remaining: 1500, duration: 1500 };
  const { nextTimer } = computeAppliedPreset(settings, paused, "classic");
  assert.equal(nextTimer, paused);
});

test("重置预设恢复工厂数字并同步当前时长", () => {
  const edited = computeUpdatedSettings(settings, timer, { workMin: 40 }).nextSettings;
  assert.equal(edited.presetValues.classic.workMin, 40);

  const paused = { ...timer, mode: "work", running: false, remaining: 40 * 60, duration: 40 * 60 };
  const { nextSettings, nextTimer } = computeResetPresets(edited, paused);
  assert.equal(nextSettings.presetValues.classic.workMin, 25);
  assert.equal(nextSettings.presetValues.deep.workMin, 50);
  assert.equal(nextSettings.presetValues.sprint.workMin, 15);
  assert.equal(nextSettings.workMin, 25);
  assert.equal(nextTimer.remaining, 25 * 60);
});

test("未命中预设时重置只恢复预设表，不改当前时长", () => {
  const custom = { ...settings, workMin: 37 };
  const paused = { ...timer, mode: "work", running: false, remaining: 37 * 60, duration: 37 * 60 };
  const { nextSettings, nextTimer } = computeResetPresets(custom, paused);
  assert.equal(nextSettings.workMin, 37);
  assert.deepEqual(nextSettings.presetValues.classic, { workMin: 25, shortMin: 5, longMin: 15 });
  assert.equal(nextTimer, paused);
});

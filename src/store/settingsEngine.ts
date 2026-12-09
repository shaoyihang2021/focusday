import type { Settings, TimerState, TimerTiming, PresetId } from "../types";
import { durationFor, minutesKeyFor } from "../lib/timer";
import {
  activePresetId,
  defaultPresetValues,
  rememberPresetEdit,
} from "../lib/timerPresets";

export interface SettingsResult {
  nextSettings: Settings;
  nextTimer: TimerState;
  /** Whether notify permission should be requested as a side effect. */
  shouldRequestNotifyPerm: boolean;
}

/** Shared helper: re-arm the paused clock when its preset length changes. */
function maybeReArmTimer(
  timer: TimerState,
  settings: Settings,
  changed: boolean,
): TimerState {
  if (!changed || timer.running) return timer;
  if (timer.timing === "stopwatch" && timer.mode === "work") return timer;
  return {
    ...timer,
    remaining: durationFor(timer.mode, settings),
    duration: durationFor(timer.mode, settings),
  };
}

/** Pure core for `updateSettings`. Returns next settings + timer alignment. */
export function computeUpdatedSettings(
  settings: Settings,
  timer: TimerState,
  patch: Partial<Settings>,
  options: { rememberPreset?: boolean } = {},
): SettingsResult {
  const next: Settings = { ...settings, ...patch };

  const durationEdited =
    patch.workMin !== undefined || patch.shortMin !== undefined || patch.longMin !== undefined;
  if (durationEdited && options.rememberPreset !== false) {
    next.presetValues = rememberPresetEdit(next.presetValues, activePresetId(settings), {
      workMin: next.workMin,
      shortMin: next.shortMin,
      longMin: next.longMin,
    });
  }

  const key = minutesKeyFor(timer.mode);
  const editedCurrentPreset = patch[key] !== undefined && patch[key] !== settings[key];
  const nextTimer = maybeReArmTimer(timer, next, editedCurrentPreset);

  return {
    nextSettings: next,
    nextTimer,
    shouldRequestNotifyPerm: patch.notify === true,
  };
}

/** Pure core for `applyPreset`. */
export function computeAppliedPreset(
  settings: Settings,
  timer: TimerState,
  presetId: PresetId,
): { nextSettings: Settings; nextTimer: TimerState } {
  const values = settings.presetValues[presetId];
  const next: Settings = { ...settings, ...values };
  const key = minutesKeyFor(timer.mode);
  const changed = values[key] !== settings[key];
  return {
    nextSettings: next,
    nextTimer: maybeReArmTimer(timer, next, changed),
  };
}

/** Pure core for `resetPresets`. */
export function computeResetPresets(
  settings: Settings,
  timer: TimerState,
): { nextSettings: Settings; nextTimer: TimerState } {
  const activeId = activePresetId(settings);
  const factory = activeId ? defaultPresetValues[activeId] : null;
  const next: Settings = {
    ...settings,
    presetValues: { ...defaultPresetValues },
    ...(factory ? factory : {}),
  };
  const key = minutesKeyFor(timer.mode);
  const changed = factory ? factory[key] !== settings[key] : false;
  return {
    nextSettings: next,
    nextTimer: maybeReArmTimer(timer, next, changed),
  };
}

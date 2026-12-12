import test from "node:test";
import assert from "node:assert/strict";
import { isBirthdayToday, resolveGiftTheme } from "../src/lib/gift.ts";
import { sanitizeState } from "../src/store/defaults.ts";

test("生日当天按 4 月 21 日判定，只看月日", () => {
  assert.equal(isBirthdayToday(new Date(2027, 3, 21, 0, 5)), true);
  assert.equal(isBirthdayToday(new Date(2027, 3, 20, 23, 59)), false);
  assert.equal(isBirthdayToday(new Date(2027, 3, 22, 0, 1)), false);
  assert.equal(isBirthdayToday(new Date(2028, 3, 21, 12)), true);
});

test("生日当天强制生日主题，其余时间用用户选择", () => {
  const birthday = new Date(2027, 3, 21, 9);
  const otherDay = new Date(2027, 3, 22, 9);
  assert.equal(resolveGiftTheme("none", birthday), "birthday");
  assert.equal(resolveGiftTheme("jade", birthday), "birthday");
  assert.equal(resolveGiftTheme("none", otherDay), "none");
  assert.equal(resolveGiftTheme("jade", otherDay), "jade");
  assert.equal(resolveGiftTheme("birthday", otherDay), "birthday");
});

test("未选择主题时默认瑜白，非法值回落到瑜白", () => {
  assert.equal(sanitizeState({}).settings.themeStyle, "jade");
  assert.equal(sanitizeState({ settings: { themeStyle: "jade" } }).settings.themeStyle, "jade");
  assert.equal(sanitizeState({ settings: { themeStyle: "none" } }).settings.themeStyle, "none");
  assert.equal(
    sanitizeState({ settings: { themeStyle: "birthday" } }).settings.themeStyle,
    "birthday",
  );
  assert.equal(sanitizeState({ settings: { themeStyle: "neon" } }).settings.themeStyle, "jade");
});

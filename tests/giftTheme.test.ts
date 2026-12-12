import test from "node:test";
import assert from "node:assert/strict";
import { isBirthdayToday } from "../src/lib/gift.ts";
import { GIFT_THEMES, sanitizeState } from "../src/store/defaults.ts";

test("生日当天按 4 月 21 日判定，只看月日", () => {
  assert.equal(isBirthdayToday(new Date(2027, 3, 21, 0, 5)), true);
  assert.equal(isBirthdayToday(new Date(2027, 3, 20, 23, 59)), false);
  assert.equal(isBirthdayToday(new Date(2027, 3, 22, 0, 1)), false);
  assert.equal(isBirthdayToday(new Date(2028, 3, 21, 12)), true);
});

test("主题只保留无与瑜白，旧数据里的生日主题回落到瑜白", () => {
  assert.deepEqual(GIFT_THEMES, ["none", "jade"]);
  assert.equal(sanitizeState({ settings: { themeStyle: "birthday" } }).settings.themeStyle, "jade");
  assert.equal(sanitizeState({ settings: { themeStyle: "none" } }).settings.themeStyle, "none");
  assert.equal(sanitizeState({}).settings.themeStyle, "jade");
});

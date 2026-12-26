import test from "node:test";
import assert from "node:assert/strict";
import { isBirthdayToday } from "../src/lib/gift.ts";
import { GIFT_THEMES, accentForGiftTheme, sanitizeState } from "../src/store/defaults.ts";

test("生日当天按 4 月 21 日判定，只看月日", () => {
  assert.equal(isBirthdayToday(new Date(2027, 3, 21, 0, 5)), true);
  assert.equal(isBirthdayToday(new Date(2027, 3, 20, 23, 59)), false);
  assert.equal(isBirthdayToday(new Date(2027, 3, 22, 0, 1)), false);
  assert.equal(isBirthdayToday(new Date(2028, 3, 21, 12)), true);
});

test("主题包含无、瑜白、刘橘、流紫、柳绿", () => {
  assert.deepEqual(GIFT_THEMES, ["none", "jade", "orange", "violet", "forest"]);
});

test("主题取值可保存，旧数据里的生日主题与非法值回落到瑜白", () => {
  for (const theme of GIFT_THEMES) {
    assert.equal(sanitizeState({ settings: { themeStyle: theme } }).settings.themeStyle, theme);
  }
  assert.equal(sanitizeState({ settings: { themeStyle: "birthday" } }).settings.themeStyle, "jade");
  assert.equal(sanitizeState({ settings: { themeStyle: "neon" } }).settings.themeStyle, "jade");
  assert.equal(sanitizeState({}).settings.themeStyle, "jade");
});

test("切换主题时同步对应强调色，瑜白与无不改动强调色", () => {
  assert.equal(accentForGiftTheme("orange"), "orange");
  assert.equal(accentForGiftTheme("violet"), "violet");
  assert.equal(accentForGiftTheme("forest"), "forest");
  assert.equal(accentForGiftTheme("jade"), null);
  assert.equal(accentForGiftTheme("none"), null);
});

import test from "node:test";
import assert from "node:assert/strict";
import { hasReachedAdult, isGiftDay } from "../src/lib/gift.ts";

test("祝福页只在 2027-04-21 当天自动打开", () => {
  assert.equal(isGiftDay(new Date(2027, 3, 21, 0, 1)), true);
  assert.equal(isGiftDay(new Date(2027, 3, 21, 23, 59)), true);
  assert.equal(isGiftDay(new Date(2027, 3, 20, 23, 59)), false);
  assert.equal(isGiftDay(new Date(2027, 3, 22, 0, 1)), false);
  // 往后每年的生日都不再自动弹出
  assert.equal(isGiftDay(new Date(2028, 3, 21, 12)), false);
  assert.equal(isGiftDay(new Date(2026, 11, 26)), false);
});

test("成年日之前锁定回顾，当天起才允许手动打开", () => {
  assert.equal(hasReachedAdult(new Date(2027, 3, 20, 23, 59)), false);
  assert.equal(hasReachedAdult(new Date(2027, 3, 21, 0, 1)), true);
  assert.equal(hasReachedAdult(new Date(2027, 3, 22)), true);
});

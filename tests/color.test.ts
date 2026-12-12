import test from "node:test";
import assert from "node:assert/strict";
import {
  brandPalette,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  normalizeHex,
  rgbToHex,
} from "../src/lib/color.ts";

test("hex 输入兼容简写、缺失 # 与大小写", () => {
  assert.equal(normalizeHex(" #FF3B30 "), "#ff3b30");
  assert.equal(normalizeHex("#abc"), "#aabbcc");
  assert.equal(normalizeHex("34c759"), "#34c759");
  assert.equal(normalizeHex("#abcd"), null);
  assert.equal(normalizeHex("zzzzzz"), null);
  assert.equal(normalizeHex(""), null);
});

test("hex 与 rgb 互转", () => {
  assert.deepEqual(hexToRgb("#007aff"), { r: 0, g: 122, b: 255 });
  assert.equal(rgbToHex({ r: 0, g: 122, b: 255 }), "#007aff");
  assert.equal(hexToRgb("nope"), null);
});

test("hex 转 HSV 落在正确的色相区间", () => {
  assert.deepEqual(hexToHsv("#ff0000"), { h: 0, s: 1, v: 1 });
  assert.deepEqual(hexToHsv("#00ff00"), { h: 120, s: 1, v: 1 });
  assert.deepEqual(hexToHsv("#0000ff"), { h: 240, s: 1, v: 1 });
  const gray = hexToHsv("#808080");
  assert.equal(gray?.s, 0);
  assert.ok(Math.abs((gray?.v ?? 0) - 0.502) < 0.01);
  assert.equal(hexToHsv("#000000")?.v, 0);
});

test("HSV 转 hex 与 hex 往返一致", () => {
  for (const hex of ["#007aff", "#ff3b30", "#ff9500", "#34c759", "#5856d6", "#ff2d55"]) {
    const hsv = hexToHsv(hex);
    assert.ok(hsv, `${hex} 应能解析`);
    assert.equal(hsvToHex(hsv), hex);
  }
});

test("色相超过 360 度时循环回绕", () => {
  assert.equal(hsvToHex({ h: 360, s: 1, v: 1 }), "#ff0000");
  assert.equal(hsvToHex({ h: -120, s: 1, v: 1 }), "#0000ff");
});

test("纯色会派生出浅色与深色两套强调色", () => {
  const palette = brandPalette("#007aff");
  assert.ok(palette);
  assert.equal(palette.light.brand, "#007aff");
  assert.match(palette.light.deep, /^#[0-9a-f]{6}$/);
  assert.match(palette.dark.brand, /^#[0-9a-f]{6}$/);
  assert.match(palette.dark.deep, /^#[0-9a-f]{6}$/);
  assert.equal(palette.light.soft, "rgba(0, 122, 255, 0.12)");
  assert.match(palette.dark.soft, /^rgba\(\d+, \d+, \d+, 0\.2\)$/);
  // 深色模式下的强调色应当更亮，浅色模式下的深色应当更暗。
  const light = hexToRgb(palette.light.deep);
  const dark = hexToRgb(palette.dark.brand);
  assert.ok(light && dark);
  assert.ok(light.b < 255);
  assert.ok(dark.g > 122);
  assert.equal(brandPalette("oops"), null);
});

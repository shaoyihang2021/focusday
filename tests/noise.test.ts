import test from "node:test";
import assert from "node:assert/strict";
import {
  NOISE_TYPES,
  defaultSettings,
  mapLegacyNoiseType,
  sanitizeState,
} from "../src/store/defaults.ts";

test("音效注册表固定为 8 个内置选项外加 custom", () => {
  assert.equal(NOISE_TYPES.length, 9);
  assert.deepEqual(
    NOISE_TYPES.filter((type) => type !== "custom"),
    [
      "off",
      "light_rain",
      "medium_rain",
      "heavy_rain",
      "campfire",
      "forest",
      "classroom",
      "library",
    ],
  );
  assert.equal(defaultSettings.noise, "off");
  assert.equal(defaultSettings.customNoise, null);
});

test("旧存档的音效值会迁移到最接近的新选项", () => {
  assert.equal(mapLegacyNoiseType("rain", null), "medium_rain");
  assert.equal(mapLegacyNoiseType("cafe", null), "classroom");
  assert.equal(mapLegacyNoiseType("white", null), "library");
  assert.equal(mapLegacyNoiseType("pink", null), "library");
  assert.equal(mapLegacyNoiseType("brown", null), "campfire");
  assert.equal(mapLegacyNoiseType("off", null), "off");
  assert.equal(mapLegacyNoiseType("light_rain", null), "light_rain");
  assert.equal(mapLegacyNoiseType("library", null), "library");
  assert.equal(mapLegacyNoiseType(null, null), "off");
  assert.equal(mapLegacyNoiseType("garbage", null), "off");
});

test("自定义音效只在有路径时保留", () => {
  assert.equal(mapLegacyNoiseType("custom", "/music/rain.mp3"), "custom");
  assert.equal(mapLegacyNoiseType("custom", null), "library");
  assert.equal(mapLegacyNoiseType("custom", "   "), "library");
});

test("sanitizeState 迁移旧噪声并保留本地音频路径", () => {
  const legacy = sanitizeState({ settings: { noise: "rain", customNoise: "/a/b.mp3" } });
  assert.equal(legacy.settings.noise, "medium_rain");
  assert.equal(legacy.settings.customNoise, "/a/b.mp3");

  const custom = sanitizeState({ settings: { noise: "custom", customNoise: "/c.mp3" } });
  assert.equal(custom.settings.noise, "custom");
  assert.equal(custom.settings.customNoise, "/c.mp3");

  const noPath = sanitizeState({ settings: { noise: "custom" } });
  assert.equal(noPath.settings.noise, "library");
  assert.equal(noPath.settings.customNoise, null);
});

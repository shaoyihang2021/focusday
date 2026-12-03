import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const signingScript = resolve("scripts/configure-android-release.mjs");
const versionScript = resolve("scripts/verify-release-version.mjs");
const gradleTemplate = `import java.util.Properties
android {
    buildTypes {
        getByName("release") {
        }
    }
}
`;

function temporaryDirectory() {
  return mkdtempSync(join(tmpdir(), "focusday-release-test-"));
}

function run(script, args, env = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

test("Android 签名脚本配置 release Gradle 且可重复执行", () => {
  const root = temporaryDirectory();
  try {
    mkdirSync(join(root, "app"), { recursive: true });
    const gradlePath = join(root, "app", "build.gradle.kts");
    writeFileSync(gradlePath, gradleTemplate);
    const env = {
      ANDROID_KEYSTORE_BASE64: Buffer.from("test-keystore").toString("base64"),
      ANDROID_KEY_ALIAS: "upload",
      ANDROID_KEY_PASSWORD: "secret:with=separators",
      ANDROID_KEYSTORE_PATH: join(root, "key.jks"),
    };
    assert.equal(run(signingScript, [root], env).status, 0);
    assert.equal(run(signingScript, [root], env).status, 0);
    const gradle = readFileSync(gradlePath, "utf8");
    assert.match(gradle, /import java\.io\.FileInputStream/);
    assert.match(gradle, /create\("release"\)/);
    assert.match(gradle, /signingConfig = signingConfigs\.getByName\("release"\)/);
    assert.equal(gradle.match(/create\("release"\)/g).length, 1);
    const properties = readFileSync(join(root, "keystore.properties"), "utf8");
    assert.match(properties, /keyAlias=upload/);
    assert.match(properties, /password=secret\\:with\\=separators/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Android 缺少 Secret 或 Base64 非法时失败且不改 Gradle", () => {
  const root = temporaryDirectory();
  try {
    mkdirSync(join(root, "app"), { recursive: true });
    const gradlePath = join(root, "app", "build.gradle.kts");
    writeFileSync(gradlePath, gradleTemplate);
    const missing = run(signingScript, [root], {
      ANDROID_KEYSTORE_BASE64: "",
      ANDROID_KEY_ALIAS: "",
      ANDROID_KEY_PASSWORD: "",
    });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /缺少 Android 发布签名配置/);

    const invalid = run(signingScript, [root], {
      ANDROID_KEYSTORE_BASE64: "not-base64",
      ANDROID_KEY_ALIAS: "upload",
      ANDROID_KEY_PASSWORD: "password",
    });
    assert.notEqual(invalid.status, 0);
    assert.equal(readFileSync(gradlePath, "utf8"), gradleTemplate);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("发布版本脚本接受对齐版本并拒绝任一不一致", () => {
  const root = temporaryDirectory();
  try {
    mkdirSync(join(root, "src-tauri"), { recursive: true });
    writeFileSync(join(root, "package.json"), JSON.stringify({ version: "1.2.3" }));
    writeFileSync(join(root, "src-tauri", "tauri.conf.json"), JSON.stringify({ version: "1.2.3" }));
    writeFileSync(join(root, "src-tauri", "Cargo.toml"), '[package]\nversion = "1.2.3"\n');
    assert.equal(run(versionScript, ["v1.2.3", root]).status, 0);
    assert.notEqual(run(versionScript, ["v1.2.4", root]).status, 0);
    writeFileSync(join(root, "src-tauri", "Cargo.toml"), '[package]\nversion = "1.2.2"\n');
    const mismatch = run(versionScript, ["v1.2.3", root]);
    assert.notEqual(mismatch.status, 0);
    assert.match(mismatch.stderr, /cargoVersion=1\.2\.2/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

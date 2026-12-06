import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const expectedCert = (process.env.EXPECTED_CERT_SHA256 ?? "").replace(/[^0-9a-f]/gi, "").toLowerCase();
const propertiesMarker = "// FocusDay release signing properties";
const signingMarker = "// FocusDay release signing config";
const assignmentMarker = "// FocusDay release signing assignment";

function decodeBase64Strict(value, name) {
  const encoded = value.replace(/\s+/g, "");
  const canonical = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if (!encoded || encoded.length % 4 !== 0 || !canonical.test(encoded)) {
    throw new Error(`${name} 不是规范的 Base64`);
  }
  const decoded = Buffer.from(encoded, "base64");
  if (decoded.length === 0 || decoded.toString("base64") !== encoded) {
    throw new Error(`${name} 无法严格解码`);
  }
  return decoded;
}

function escapeProperty(value) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t")
    .replace(/([=:#!])/g, "\\$1")
    .replace(/^ /, "\\ ")
    .replace(/[^\x20-\x7e]/g, (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
}

function readFingerprint(keystorePath, alias, password) {
  const keytool = process.env.JAVA_HOME
    ? path.join(process.env.JAVA_HOME, "bin", "keytool")
    : "keytool";
  const result = spawnSync(
    keytool,
    [
      "-J-Duser.language=en",
      "-list",
      "-v",
      "-keystore",
      keystorePath,
      "-storepass",
      password,
      "-alias",
      alias,
    ],
    { encoding: "utf8" },
  );
  if (result.error) return { error: result.error.message };
  if (result.status !== 0) {
    const reason = (result.stderr || result.stdout).trim().split("\n")[0] ?? "keytool 执行失败";
    return { error: reason };
  }
  const match = /SHA256:\s*([0-9A-Fa-f:]+)/.exec(result.stdout);
  return match
    ? { digest: match[1].replace(/:/g, "").toLowerCase() }
    : { error: "keytool 输出中没有 SHA256 指纹" };
}

function configureGradle(source) {
  let gradle = source;
  const imports = ["import java.io.FileInputStream", "import java.util.Properties"];
  for (const importLine of imports.reverse()) {
    if (!gradle.includes(importLine)) gradle = `${importLine}\n${gradle}`;
  }
  if (!gradle.includes(propertiesMarker)) {
    const properties = `${propertiesMarker}
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("keystore.properties")
keystoreProperties.load(FileInputStream(keystorePropertiesFile))`;
    if (!/^android\s*\{\s*$/m.test(gradle)) throw new Error("找不到 android 块");
    gradle = gradle.replace(/^android\s*\{/m, `${properties}\n\nandroid {`);
  }
  if (!gradle.includes(signingMarker)) {
    const signingConfig = `    ${signingMarker}
    signingConfigs {
        create("release") {
            keyAlias = keystoreProperties["keyAlias"] as String
            keyPassword = keystoreProperties["keyPassword"] as String
            storeFile = file(keystoreProperties["storeFile"] as String)
            storePassword = keystoreProperties["storePassword"] as String
        }
    }`;
    if (!/^[ \t]*buildTypes\s*\{\s*$/m.test(gradle)) throw new Error("找不到 buildTypes 块");
    gradle = gradle.replace(/^[ \t]*buildTypes\s*\{/m, `${signingConfig}\n\n    buildTypes {`);
  }
  if (!gradle.includes(assignmentMarker)) {
    const buildTypes = /^[ \t]*buildTypes\s*\{\s*$/m.exec(gradle);
    if (!buildTypes) throw new Error("找不到 buildTypes 块");
    const afterBuildTypes = gradle.slice(buildTypes.index);
    const release = /^([ \t]*)getByName\("release"\)\s*\{\s*$/m.exec(afterBuildTypes);
    if (!release) throw new Error('找不到 getByName("release") 块');
    const insertion = buildTypes.index + release.index + release[0].length;
    const assignment = `\n${release[1]}    ${assignmentMarker}\n${release[1]}    signingConfig = signingConfigs.getByName("release")`;
    gradle = `${gradle.slice(0, insertion)}${assignment}${gradle.slice(insertion)}`;
  }
  return gradle;
}

const candidates = [];
if (process.env.ANDROID_KEYSTORE_BASE64?.trim()) {
  candidates.push({
    name: "ANDROID_KEYSTORE_BASE64",
    base64: process.env.ANDROID_KEYSTORE_BASE64,
    alias: process.env.ANDROID_KEY_ALIAS?.trim(),
    password: process.env.ANDROID_KEY_PASSWORD,
  });
}
if (process.env.ANDROID_DEBUG_KEYSTORE_BASE64?.trim()) {
  candidates.push({
    name: "ANDROID_DEBUG_KEYSTORE_BASE64",
    base64: process.env.ANDROID_DEBUG_KEYSTORE_BASE64,
    alias: process.env.ANDROID_DEBUG_KEY_ALIAS?.trim() || "androiddebugkey",
    password: process.env.ANDROID_DEBUG_KEY_PASSWORD || "android",
  });
}
if (candidates.length === 0) {
  throw new Error("缺少 Android 签名 Secrets");
}

const workDir = mkdtempSync(path.join(os.tmpdir(), "focusday-keystore-"));
const inspected = [];
try {
  for (const candidate of candidates) {
    if (!candidate.alias || !candidate.password) {
      inspected.push({ ...candidate, error: "缺少别名或密码" });
      continue;
    }
    try {
      const bytes = decodeBase64Strict(candidate.base64, candidate.name);
      const file = path.join(workDir, `${candidate.name}.keystore`);
      writeFileSync(file, bytes, { mode: 0o600 });
      const { digest, error } = readFingerprint(file, candidate.alias, candidate.password);
      inspected.push({ ...candidate, digest, error, bytes });
    } catch (error) {
      inspected.push({ ...candidate, error: error.message });
    }
  }

  const readable = inspected.filter((candidate) => candidate.digest);
  const chosen = expectedCert
    ? readable.find((candidate) => candidate.digest === expectedCert)
    : readable[0];

  if (!chosen) {
    const detail = inspected
      .map((candidate) => `${candidate.name}=${candidate.digest ?? `不可用（${candidate.error}）`}`)
      .join("，");
    throw new Error(
      expectedCert
        ? `没有密钥匹配现有证书 ${expectedCert}，${detail}`
        : `无法读取任何 Android 签名密钥，${detail}`,
    );
  }

  const androidRoot = path.resolve(process.argv[2] ?? "src-tauri/gen/android");
  const gradlePath = path.join(androidRoot, "app/build.gradle.kts");
  const keystorePath = path.join(androidRoot, "release.keystore");
  const propertiesPath = path.join(androidRoot, "keystore.properties");
  const gradle = configureGradle(readFileSync(gradlePath, "utf8"));
  const properties = [
    `keyAlias=${escapeProperty(chosen.alias)}`,
    `keyPassword=${escapeProperty(chosen.password)}`,
    `storeFile=${escapeProperty(keystorePath)}`,
    `storePassword=${escapeProperty(chosen.password)}`,
    "",
  ].join("\n");

  writeFileSync(gradlePath, gradle);
  writeFileSync(keystorePath, chosen.bytes, { mode: 0o600 });
  writeFileSync(propertiesPath, properties, { mode: 0o600 });
  chmodSync(keystorePath, 0o600);
  chmodSync(propertiesPath, 0o600);
  console.log(`Android release 签名配置完成，使用 ${chosen.name}（证书 ${chosen.digest}）。`);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? "src-tauri/gen/android");
const required = ["ANDROID_KEYSTORE_BASE64", "ANDROID_KEY_ALIAS", "ANDROID_KEY_PASSWORD"];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  throw new Error(`缺少 Android 发布签名配置：${missing.join(", ")}`);
}

const encoded = process.env.ANDROID_KEYSTORE_BASE64.replace(/\s/g, "");
if (
  encoded.length === 0 ||
  encoded.length % 4 !== 0 ||
  !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
) {
  throw new Error("ANDROID_KEYSTORE_BASE64 不是有效的 Base64 密钥库");
}
const keystore = Buffer.from(encoded, "base64");
if (keystore.length === 0 || keystore.toString("base64") !== encoded) {
  throw new Error("ANDROID_KEYSTORE_BASE64 解码结果无效");
}

const keystorePath = resolve(
  process.env.ANDROID_KEYSTORE_PATH ?? join(root, "release.keystore.jks"),
);
writeFileSync(keystorePath, keystore, { mode: 0o600 });

// java.util.Properties uses backslash escapes. Escape separators as well so a
// password or Windows path cannot change the meaning of the following entry.
const property = (value) =>
  value.replace(/\\/g, "\\\\").replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/([ :=#])/g, "\\$1");
const properties = [
  `password=${property(process.env.ANDROID_KEY_PASSWORD)}`,
  `keyAlias=${property(process.env.ANDROID_KEY_ALIAS)}`,
  `storeFile=${property(keystorePath)}`,
].join("\n");
writeFileSync(join(root, "keystore.properties"), `${properties}\n`, { mode: 0o600 });

const gradlePath = join(root, "app", "build.gradle.kts");
let gradle = readFileSync(gradlePath, "utf8");
const marker = "// FocusDay release signing";
if (!gradle.includes(marker)) {
  if (!gradle.includes("import java.util.Properties")) {
    throw new Error("Android Gradle 模板缺少 Properties 导入，停止自动修改");
  }
  gradle = gradle.replace(
    "import java.util.Properties",
    "import java.io.FileInputStream\nimport java.util.Properties",
  );

  const buildTypes = "    buildTypes {";
  if (!gradle.includes(buildTypes)) {
    throw new Error("Android Gradle 模板缺少 buildTypes，停止自动修改");
  }
  const signingConfig = `    signingConfigs {
        ${marker}
        create("release") {
            val keystorePropertiesFile = rootProject.file("keystore.properties")
            val keystoreProperties = Properties()
            if (keystorePropertiesFile.exists()) {
                keystoreProperties.load(FileInputStream(keystorePropertiesFile))
            }
            keyAlias = keystoreProperties["keyAlias"] as String
            keyPassword = keystoreProperties["password"] as String
            storeFile = file(keystoreProperties["storeFile"] as String)
            storePassword = keystoreProperties["password"] as String
        }
    }
`;
  gradle = gradle.replace(buildTypes, `${signingConfig}${buildTypes}`);

  const release = '        getByName("release") {';
  if (!gradle.includes(release)) {
    throw new Error("Android Gradle 模板缺少 release buildType，停止自动修改");
  }
  gradle = gradle.replace(
    release,
    `${release}\n            signingConfig = signingConfigs.getByName("release")`,
  );
  writeFileSync(gradlePath, gradle);
}

console.log("Android release 签名配置已生成；密钥库内容不会写入日志。");

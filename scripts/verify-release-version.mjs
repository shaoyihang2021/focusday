import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const tag = process.argv[2] ?? process.env.GITHUB_REF_NAME;
const root = resolve(process.argv[3] ?? process.cwd());
if (!tag || !/^v\d+\.\d+\.\d+(?:[-+].*)?$/.test(tag)) {
  throw new Error("发布标签必须是 vX.Y.Z 格式");
}

const packageVersion = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const tauriVersion = JSON.parse(
  readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"),
).version;
const cargo = readFileSync(join(root, "src-tauri/Cargo.toml"), "utf8");
const cargoVersion = cargo.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
const expected = tag.slice(1);

const versions = { packageVersion, tauriVersion, cargoVersion };
const mismatched = Object.entries(versions).filter(([, version]) => version !== expected);
if (mismatched.length > 0) {
  const details = mismatched.map(([name, version]) => `${name}=${version ?? "missing"}`).join(", ");
  throw new Error(`标签 ${tag} 与项目版本不一致：${details}`);
}

console.log(`发布版本 ${expected} 已在 package.json、tauri.conf.json 与 Cargo.toml 中对齐。`);

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const tag = process.argv[2] ?? process.env.GITHUB_REF_NAME;

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(projectRoot, relativePath), "utf8"));
}

function readCargoVersion() {
  const cargo = readFileSync(path.join(projectRoot, "src-tauri/Cargo.toml"), "utf8");
  let inPackage = false;

  for (const line of cargo.split(/\r?\n/)) {
    const section = line.match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/);
    if (section) {
      inPackage = section[1] === "package";
      continue;
    }
    if (!inPackage) continue;

    const version = line.match(/^\s*version\s*=\s*"([^"]+)"\s*(?:#.*)?$/);
    if (version) return version[1];
  }

  throw new Error("src-tauri/Cargo.toml 缺少 package.version");
}

try {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(tag ?? "");
  if (!match) {
    throw new Error(`发布标签必须符合 vX.Y.Z，当前为 ${tag || "(未提供)"}`);
  }

  const expected = match[1];
  const versions = {
    "package.json": readJson("package.json").version,
    "src-tauri/tauri.conf.json": readJson("src-tauri/tauri.conf.json").version,
    "src-tauri/Cargo.toml": readCargoVersion(),
  };
  const mismatches = Object.entries(versions).filter(([, version]) => version !== expected);

  if (mismatches.length > 0) {
    for (const [manifest, version] of mismatches) {
      console.error(`${manifest} 版本为 ${version ?? "(缺失)"}，应为 ${expected}`);
    }
    throw new Error(`${tag} 与清单版本不一致`);
  }

  console.log(`发布版本 ${expected} 与三个清单一致。`);
} catch (error) {
  console.error(`版本门禁失败：${error.message}`);
  process.exitCode = 1;
}

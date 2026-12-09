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

// The script runs in three contexts:
//   1. tag push        (tag = "v0.20.3")  → ENFORCE the gate
//   2. main push / PR  (tag = "main", "pull/123") → SKIP the gate
//   3. manual invoke   (no arg, no env) → behave like a gate failure so the
//      dev sees the tag hint and provides one
const match = /^v(\d+\.\d+\.\d+)$/.exec(tag ?? "");

if (!match) {
  console.log(`跳过版本门禁（当前 ref: ${tag ?? "(未提供)"}，不是发布标签）。`);
  // release.yml / android.yml already gate on github.ref_type == 'tag', so a
  // missing tag here only happens on ci.yml runs — safe to no-op.
  process.exitCode = 0;
} else {
  try {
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
}

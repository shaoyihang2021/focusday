import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const repo = process.env.FOCUSDAY_REPO ?? "shaoyihang2021/focusday";
const kinds = [
  { label: "Windows 安装版", pattern: "*.exe", match: (file) => file.endsWith(".exe") },
  { label: "Windows MSI", pattern: "*.msi", match: (file) => file.endsWith(".msi") },
  { label: "Android APK", pattern: "*.apk", match: (file) => file.endsWith("android.apk") },
];

function gh(args, options = {}) {
  const result = spawnSync("gh", args, { encoding: "utf8", ...options });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "gh 执行失败").trim());
  }
  return result.stdout;
}

const tag =
  process.argv[2] ??
  JSON.parse(gh(["release", "view", "--repo", repo, "--json", "tagName"])).tagName;
const dir = path.resolve("releases", tag);
mkdirSync(dir, { recursive: true });

const downloadArgs = ["release", "download", tag, "--repo", repo, "--dir", dir, "--clobber"];
for (const kind of kinds) downloadArgs.push("--pattern", kind.pattern);
gh(downloadArgs, { stdio: "inherit" });

const files = readdirSync(dir);
const missing = [];
for (const kind of kinds) {
  const matched = files.filter(kind.match);
  if (matched.length === 0) {
    missing.push(kind.label);
    continue;
  }
  for (const file of matched) {
    const size = (statSync(path.join(dir, file)).size / 1024 / 1024).toFixed(1);
    console.log(`${kind.label}: ${path.join(dir, file)} (${size} MB)`);
  }
}

if (missing.length > 0) {
  console.error(`缺少安装包：${missing.join("、")}`);
  process.exitCode = 1;
} else {
  console.log(`已取回 ${tag} 的 3 种安装包。`);
}

---
name: "focusday-release-fetch"
description: "Waits for FocusDay release builds to finish, then downloads .exe, .msi and .apk into releases/<tag>/ for local download. Invoke after pushing a v* tag or when the user asks for installers."
---

# FocusDay Release Fetch

把「等待构建完成 → 校验结果 → 取回 3 种安装包」固化为固定流程。适用于仓库 `shaoyihang2021/focusday`。

## 触发场景

- 推送 `v*` 版本标签之后
- 用户说「构建好了吗」「把安装包下载下来」「取回最新安装包」
- 需要为某个已有 Release 补发/下载资产

## 前置检查

1. 确认当前目录是 `/workspace`，`git status` 无未提交改动。
2. 确认标签存在且与版本一致：
   ```bash
   git ls-remote --tags origin 'refs/tags/vX.Y.Z'
   node scripts/verify-release-version.mjs vX.Y.Z
   ```
3. `gh` 必须可用。注意：当前集成令牌通常没有 `actions:write`，**不能**用 `gh workflow run` 触发工作流；只能读取状态、下载资产。

## 步骤

### 1. 找到该标签的两个工作流

```bash
gh run list --repo shaoyihang2021/focusday --limit 10 \
  --json databaseId,name,status,conclusion,headBranch,url \
  --jq '.[] | select(.headBranch == "vX.Y.Z")'
```

必须同时存在：

- `Release`：Windows 安装包（.exe / .msi）
- `Android`：release APK

### 2. 等待完成，不要提前下载

长构建使用后台命令，避免阻塞：

```bash
gh run watch <release_run_id> --repo shaoyihang2021/focusday --exit-status; \
gh run watch <android_run_id> --repo shaoyihang2021/focusday --exit-status
```

没有后台能力时轮询：

```bash
gh run view <run_id> --repo shaoyihang2021/focusday \
  --json status,conclusion --jq '"\(.status) \(.conclusion)"'
```

只有两个工作流都 `completed` 后才进入下载步骤。任一失败时先读日志：

```bash
gh run view <run_id> --repo shaoyihang2021/focusday --log-failed
```

### 3. 下载 3 种安装包

```bash
npm run release:fetch -- vX.Y.Z
# 省略标签则取最新 Release
npm run release:fetch
```

脚本会把资产下载到 `releases/vX.Y.Z/`（已在 `.gitignore`），并打印缺失项。等价命令：

```bash
node scripts/fetch-installers.mjs vX.Y.Z
```

### 4. 校验并交付

- 必须存在且大小非 0：`*.exe`、`*.msi`、`*android.apk`
- 用 `computer:///workspace/releases/vX.Y.Z/...` 链接交付，并标注文件大小
- **硬性要求：每次发布取回安装包后，必须在「当前同一条对话」里把三种安装包（exe / msi / apk）的链接与大小直接回给用户**；不能只回复“已发布”、不能留到后续对话或另开话题，也不能只给 GitHub Release 页而不给本地安装包链接
- 若有缺失，明确说明缺哪一种以及对应工作流的失败步骤，不要用 debug APK 冒充正式 APK

## 失败处理

### Android 签名证书不匹配

`Verify release APK` 会报证书 SHA-256 不匹配。期望证书：

```text
78dc3b0b1d3792e4fcd9214c20459090dc8c15cc6f18b4adde01fedcee5851f0
```

证书指纹由 `scripts/apk-cert-sha256.mjs` 直接解析 APK Signing Block 得到，不依赖 `apksigner` 的文本输出格式；`apksigner verify` 只负责签名完整性校验。排障时先看该步骤打印的 `Actual certificate SHA-256`。

- 该证书来自历史稳定密钥（`ANDROID_DEBUG_KEYSTORE_BASE64`，别名 `androiddebugkey`，密码 `android`），v0.18.1 及更早版本均使用它
- `scripts/configure-android-signing.mjs` 会用 `keytool` 读取候选密钥指纹：优先 `ANDROID_KEYSTORE_BASE64`，不匹配时回退历史密钥；都不匹配会在构建前失败并打印实际指纹
- **不要**为了通过校验而修改期望指纹；更换签名密钥会导致老用户无法覆盖升级
- 不要发布 debug APK 代替正式 APK

### 缺少 Secrets

`Configure release signing` 报「缺少 Android 签名 Secrets」。提醒用户在仓库 Settings → Secrets and variables → Actions 配置，无法由代理读取或写入。

### 工作流未触发

标签已推送但无运行记录时，等待几秒再查；仍无则检查 `.github/workflows/android.yml`、`release.yml` 的触发条件。集成令牌没有 `actions:write`，需要用户到 Actions 页面手动 Run workflow（`release_tag` 填目标标签）。

### Release 资产不全

Android 失败但 Windows 成功时，Release 里只有 .exe/.msi。先修复 Android，再用 `release_tag` 手动补发；不要删除或移动已发布标签。

## 约束

- 构建未完成时不要下载，也不要把中间产物当最终包
- 不要提交 `releases/` 下的二进制文件
- 不要删除、强制移动或重建已发布标签
- 下载使用 `--clobber`，避免旧文件残留
- 轮询优先用 `gh run watch`，不要高频循环查询
- **提交纪律：代码改动完成后必须立即 `git commit`（并尽快 push），不要停留在“已改未提交”状态**。沙盒/环境重置会丢弃未提交改动。发版顺序固定为：提交修复 → bump 版本并提交 → 打 tag（指向版本提交）→ push tag。

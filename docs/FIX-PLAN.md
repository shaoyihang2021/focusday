# FocusDay 修复计划

> 版本：0.18.1  
> 审查日期：2026-12-02  
> 范围：前端（React/Zustand）、Tauri 原生层（Rust）、CI/发布流程  
> 性质：只读审查后产出的修复方案，本文档不包含已实施的代码改动

---

## 0. 结论摘要

本次审查未发现需要立即停服的 P0 问题，但有 6 类问题会直接造成数据丢失、错误发布或安全边界失守：

1. Android 正式 Release 上传的是 debug APK，且缺密钥时仍继续发布。
2. 备份只做了浅层清洗，损坏或恶意 JSON 可以通过校验，随后让页面崩溃或污染统计。
3. 三个番茄时长没有范围限制，导入零时长且开启自动开始后会形成无限结算循环。
4. 多窗口用完整 `AppState` 互相覆盖，没有并发控制，会稳定丢失修改。
5. 删除任务会同时删掉按任务/标签的历史统计，与界面承诺不一致。
6. Tauri 文件命令直接信任前端传入路径，CSP 关闭，所有窗口共享全部权限。

修复顺序按“先阻止错误发布 → 再保护数据 → 再修统计 → 再收紧原生边界 → 最后处理交互与体验”推进。每个条目都可以独立成一个 PR。

### 验证基线

| 检查 | 结果 |
|---|---|
| `npm run test:logic` | 39/39 通过 |
| `npm ci && npm run build` | 类型检查与生产构建通过 |
| `npm audit --registry=https://registry.npmjs.org` | 0 项已知漏洞 |
| `cargo test --manifest-path src-tauri/Cargo.toml` | 本环境缺少 `glib-2.0`，未能运行；CI 也未运行该测试 |
| Windows / Android 真机 | 未验证 |

---

## 1. 修复原则

### 1.1 完成定义（DoD）

每个修复条目必须同时满足：

- 有明确的复现步骤，修复后按原步骤无法复现。
- 有对应的自动化测试；无法自动化的必须写入本文档的手动回归清单。
- 不改变已有用户数据的语义；如需迁移，必须旧版本可读、可回滚。
- `npm run build`、`npm run test:logic`、`cargo test`、`cargo clippy -- -D warnings` 全部通过。
- 不新增静默失败；失败必须进入日志或用户可见提示。

### 1.2 约束

- 不整体重写状态层，不引入大型状态管理库。
- 不为单个问题加临时开关或兼容分支；修正根因。
- 所有入口共用同一套边界校验，而不是在 UI、导入、命令三处各写一份。
- 数据迁移必须带 `schemaVersion`，且一次只做一次。

---

## 2. 批次总览

| 批次 | 目标 | 条目 | 依赖 |
|---|---|---|---|
| 0 | 停止错误发布，建立门禁 | FIX-01、FIX-02 | 无 |
| 1 | 数据不丢、不崩、不循环 | FIX-03、FIX-04、FIX-05、FIX-06 | FIX-02 |
| 2 | 统计口径正确 | FIX-07、FIX-08、FIX-09 | FIX-05 |
| 3 | 原生边界与生命周期 | FIX-10、FIX-11、FIX-12、FIX-13 | 无 |
| 4 | 任务与交互正确性 | FIX-14、FIX-15、FIX-16、FIX-17 | FIX-06 |
| 5 | 可用性与长期维护 | FIX-18、FIX-19 | 无 |

---

## 3. 批次 0：发布止血与门禁

### FIX-01 正式发布不得使用 debug APK

**优先级：P1**  
**位置：** `.github/workflows/android.yml:57-95`、`.github/workflows/android.yml:113-124`

**问题：**

- 构建命令为 `npx tauri android build --debug --apk`，正式 Release 资产是 `debuggable` 包。
- 缺少 `ANDROID_DEBUG_KEYSTORE_BASE64` 时只输出 warning，继续使用 Runner 临时密钥签名。
- 临时密钥每次构建都不同，会导致后续版本无法覆盖安装。
- 仅在 `STABLE_SIGNING=1` 时校验签名，等于默认不校验。

**修复方案：**

1. 正式标签（`v*`）改为 release 构建：

   ```bash
   npx tauri android build --apk --target aarch64 --ci
   ```

2. 新增独立的 Android 发布密钥：
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
3. 在 `src-tauri/gen/android/app/build.gradle.kts` 的 `signingConfigs.release` 中读取上述环境变量。
4. 缺少任一密钥时 `exit 1`，不允许降级为临时签名。
5. 签名校验改为无条件执行，并与预期证书 SHA-256 比对。

**验收标准：**

- 标签构建产物使用 release 签名。
- 删除任一密钥后工作流失败，且不产生 Release 资产。
- 连续两次同版本构建的 APK 证书一致，可覆盖安装。

**测试要求：**

- 在 fork 仓库用无密钥配置跑一次 tag 构建，确认失败。
- 用固定密钥连续构建两次，`apksigner verify --print-certs` 输出一致。

---

### FIX-02 CI 与发布门禁

**优先级：P1**  
**位置：** `.github/workflows/ci.yml:31-66`、`.github/workflows/release.yml:37-53`、`.github/workflows/android.yml:113-124`

**问题：**

- Rust job 只执行 `cargo check`，已有的 7 个 Rust 单测不进入 CI。
- 发布不依赖 CI 成功，也不校验标签、`package.json`、`tauri.conf.json`、`Cargo.toml` 三处版本一致。
- Android 上传依赖 Windows 先创建 Release，只等待约 10 分钟；Windows 失败会连带 Android 上传失败。
- 发布任务持有 `contents: write`，但 `tauri-action@v0`、`rust-cache@v2` 等只固定标签，属于供应链风险。

**修复方案：**

1. CI 增加：

   ```bash
   cargo test --locked --manifest-path src-tauri/Cargo.toml
   cargo clippy --locked --manifest-path src-tauri/Cargo.toml -- -D warnings
   ```

2. 新增 `verify-version` job：

   ```bash
   tag="${GITHUB_REF_NAME#v}"
   pkg=$(node -p "require('./package.json').version")
   conf=$(node -p "require('./src-tauri/tauri.conf.json').version")
   cargo=$(grep -m1 '^version' src-tauri/Cargo.toml | cut -d'"' -f2)
   [ "$tag" = "$pkg" ] && [ "$tag" = "$conf" ] && [ "$tag" = "$cargo" ]
   ```

3. Release 流程改为：`verify-version` → `create-release` → Windows/Android 并行上传；Android 不再轮询等待 Windows。
4. 写权限只授予上传任务；构建任务默认 `contents: read`。
5. 第三方 Action 固定完整 commit SHA；升级时显式改 SHA。
6. Android job 增加 `needs: verify-version`。

**验收标准：**

- 标签与任一清单版本不一致时，发布在构建前失败。
- Windows 失败不影响 Android 产物上传，反之亦然。
- CI 能看到 Rust 测试结果。

**测试要求：**

- 用 `v0.18.2` 标签配 0.18.1 清单验证失败。
- 人为让 Windows job 失败，确认 Android 仍完成上传。

---

## 4. 批次 1：数据安全与一致性

### FIX-03 备份导入必须有完整 Schema 校验

**优先级：P1**  
**位置：** `src/lib/backup.ts:32-48`、`src/store/defaults.ts:277-429`

**问题：**

`sanitizeState` 只对部分字段做了归一化：

- `todos` 直接展开原对象，未验证 `id/title/done/createdAt`。
- `countdowns` 直接展开原对象，未验证 `id/title/date`。
- 不检查 ID 重复，也不限制条目数量。
- 日期只做字符串形状检查，`2026-99-99` 也能通过。
- 数组中存在 `null` 时，访问 `todo.tags` 或 `entry.calendar` 会直接抛错。
- 导入 `countdown.date = null` 后，进入倒数日页面会在 `src/lib/date.ts:101-108` 的 `split` 处崩溃。
- 导入 `timer.running = true` 且 `endAt = null` 会显示运行中，但引擎永远不会结算。

**修复方案：**

1. 新建 `src/store/validate.ts`，提供逐字段守卫：

   ```ts
   type Result<T> = { ok: true; value: T } | { ok: false; reason: string };

   export function parseBackup(input: unknown): Result<AppState>;
   ```

2. 字段规则：

   | 实体 | 必填校验 |
   |---|---|
   | `tags` | `id` 非空唯一、`name` 非空、`color` 为 `#RRGGBB` |
   | `todos` | `id` 唯一、`title` 非空、`done` 布尔、`priority ∈ 0/1/2`、`estimate 1-99`、`completed >= 0`、`createdAt` 有限数 |
   | `countdowns` | `id` 唯一且匹配 `^[A-Za-z0-9_-]{1,64}$`、`title` 非空、`date` 是真实日期、`repeat` 枚举合法、`intervalDays 1-3650` |
   | `focusByDay` | 键是真实 `YYYY-MM-DD`，`minutes/count` 为非负有限数 |
   | `settings` | 所有数值复用 UI 的 `MINUTES_RANGE` 与上下限 |
   | `timer` | 强制校验状态组合，见下条 |

3. 校验失败时**整体拒绝导入**，返回具体字段路径（如 `countdowns[3].date`），不要“清洗一半继续导入”。
4. 增加 `schemaVersion: 1`；后续迁移按版本号执行一次。
5. 导入时统一暂停计时器：

   ```ts
   merged.timer = {
     ...merged.timer,
     running: false,
     endAt: null,
     startedAt: null,
   };
   ```

   避免导入后由多个窗口重复结算。

**验收标准：**

- `{"countdowns":[{"id":"x","title":"x","date":null}]}` 被拒绝，并提示字段错误。
- `todos: [null]` 不抛异常，返回可读错误。
- 重复 ID、非法日期、负数统计均被拒绝。
- 导入后计时器一定是暂停状态。

**测试要求：**

`tests/backup.test.ts` 至少覆盖：

- 空对象、`null`、数组、字符串等非对象输入。
- 数组内 `null`。
- 必填字段缺失的每个实体。
- `date: null`、`2026-99-99`、`2026-02-30`。
- 重复 ID。
- `running/endAt/startedAt` 的非法组合。
- 超长字符串与超大数组（限制条数）。

---

### FIX-04 设置边界与零时长结算防御

**优先级：P1**  
**位置：** `src/store/defaults.ts:346-351`、`src/store/defaults.ts:171-188`、`src/store/useAppStore.ts:554-617`

**问题：**

- `presetValues` 用 `clampMinutes` 限制了范围，但顶层 `workMin/shortMin/longMin` 只做 `asNumber`，可以导入 `0` 或负数。
- `longEvery` 未取整、未限制范围。
- `completeSession` 在 `workedMinutes = 0` 时仍然执行 `count + 1` 并继续自动开始，形成零秒循环。
- 每轮循环都会广播、写盘、播提示音并发送通知。

**修复方案：**

1. 顶层设置复用同一套范围：

   ```ts
   workMin: clampMinutes(settings.workMin, MINUTES_RANGE.work, defaultSettings.workMin),
   shortMin: clampMinutes(settings.shortMin, MINUTES_RANGE.short, defaultSettings.shortMin),
   longMin: clampMinutes(settings.longMin, MINUTES_RANGE.long, defaultSettings.longMin),
   longEvery: clampMinutes(settings.longEvery, { min: 2, max: 8 }, defaultSettings.longEvery),
   ```

2. `completeSession` 再防御一次：

   ```ts
   if (finished === "work" && workedMinutes <= 0) {
     // 不记番茄、不加分钟，切到休息但保持暂停
   }
   ```

3. `start` 时若当前模式时长为 0，直接拒绝并提示，不进入运行态。
4. `roundMinutes` 与 `initialSeconds` 对非有限值返回安全值。

**验收标准：**

- 导入 `workMin/shortMin/longMin = 0` 后，设置页显示为合法下限。
- 即使绕过 UI 强行写入 0，也不会出现自动循环。
- 番茄计数不为 0 分钟增加。

**测试要求：**

- 三个时长分别为 `-1`、`0`、`999`、`NaN`、`Infinity`。
- `autoStart = true` 且时长为 0 时，连续 tick 10 次计数不变。

---

### FIX-05 持久化必须保证最后一次操作落盘

**优先级：P1**  
**位置：** `src/store/useAppStore.ts:126-138`、`src/store/persist.ts:19-54`、`src-tauri/src/lib.rs:631-635`

**问题：**

1. 保存有 300ms 防抖，但浏览器刷新、窗口关闭、托盘退出都没有等待 `flushPersist`。
2. `quit_app` 直接 `app.exit(0)`，不通知前端 flush。
3. Tauri 写盘失败后写入 `localStorage`，但下次 Tauri 恢复可用时只读旧磁盘状态，忽略较新的回退副本。
4. 两种后端写失败都可能被静默忽略，用户看到的是“已保存”。

**修复方案：**

1. 建立单写队列：

   ```ts
   let writeChain = Promise.resolve();
   let lastRevision = 0;

   function scheduleSave(state: AppState, revision: number) {
     writeChain = writeChain
       .then(() => saveState(state, revision))
       .catch((err) => reportPersistFailure(err));
   }
   ```

2. 退出流程：
   - 前端主动退出：先 `await flushPersist()`，再 `invoke("quit_app")`。
   - 托盘退出：Rust 先 `emit_to("main", "fd://before-quit")`，等待前端 `fd://quit-ready` 或 2 秒超时后再 `exit(0)`。
   - 浏览器：监听 `pagehide`，同步写入 `localStorage`。
3. 增加存储元信息：

   ```ts
   type PersistMeta = { backend: "tauri" | "localStorage"; revision: number; savedAt: number };
   ```

   启动时比较 Tauri Store 与 `localStorage` 的 `savedAt/revision`，选择较新且完整的副本；迁移后清理旧副本。
4. `saveState` 返回 `{ ok, backend }`；连续失败时在主界面显示可关闭的持久化告警，而不是只打 console。

**验收标准：**

- 新增任务后立刻托盘退出，重启后任务仍在。
- 模拟 Tauri 写失败后恢复，下一次启动读到最新的 localStorage 副本。
- 连续写失败时用户能看到提示。

**测试要求：**

- 单元测试：模拟 store 写失败、LS 写失败、两者时间戳冲突。
- 手动测试：Windows 托盘退出、Alt+F4、任务管理器结束前的正常退出路径。

---

### FIX-06 多窗口改为单写者模型

**优先级：P1**  
**位置：** `src/store/useAppStore.ts:114-138`、`src/store/useAppStore.ts:632-644`、`src/store/persist.ts:56-75`

**问题：**

- 每次修改广播完整 `AppState`，远端直接 `hydrate` 覆盖。
- 没有修订号、操作 ID 或冲突合并。
- 主窗口新增任务、小组件基于旧状态暂停计时，后到的旧快照会覆盖新任务，反之亦然。
- 浏览器多标签页没有 `BroadcastChannel` 或 `storage` 监听，后写者稳定覆盖先写者。
- 监听在首次加载后才注册，初始化期间可能漏事件。

**修复方案：**

采用“主窗口是唯一写者”的模型：

1. 主窗口独占 `persist` 与 `saveState`。
2. 小组件与倒数日窗口不直接修改持久化状态，只发送意图：

   ```ts
   type Intent =
     | { type: "timer/toggle" }
     | { type: "timer/pause" }
     | { type: "todo/toggle"; id: string }
     | { type: "countdown/unpin"; id: string };
   ```

   通过 `emit("fd://intent", intent)` 发送。
3. 主窗口监听 `fd://intent`，调用对应 store action，再广播带 `revision` 的完整状态：

   ```ts
   type StateMessage = { revision: number; state: AppState };
   ```

4. 接收方只在 `revision > localRevision` 时应用；本地 UI 的乐观更新如果被拒绝，需要回滚或等待主窗口回执。
5. 监听必须在 `hydrate` 之前注册；启动顺序改为：
   `listen → load → hydrate → subscribe → show window`。
6. 浏览器开发环境用 `BroadcastChannel("focusday")` 传递同样的 intent，保证行为一致。

**验收标准：**

- 主窗口新增任务的同时，小组件暂停计时，两边修改都保留。
- 两个浏览器标签页依次新增任务，两个任务都在。
- 初始化期间发生的修改不会丢失。

**测试要求：**

- 用两个 `WebviewWindow` 或两个浏览器标签页做并发脚本：交替执行 50 次修改，最终状态包含全部操作。
- 模拟乱序事件（revision 2 在 3 之后到达），旧事件被忽略。

**风险：**

这是本次最大的结构性改动。若短期无法完成，至少先实现 `revision` 忽略旧事件 + 串行写盘，降低覆盖概率；但不要把它当成最终方案。

---

### FIX-07 专注历史与任务生命周期解耦

**优先级：P1**  
**位置：** `src/store/useAppStore.ts:272-286`、`src/lib/focusBreakdown.ts:16-43`、`src/components/TodoView.tsx:599-615`

**问题：**

任务排行、标签统计、未打标签统计都从当前 `todos` 派生。删除任务或“清除已完成”后：

- `focusByDay` 总时长还在。
- 按任务、按标签的统计立即减少或消失。
- 与删除确认框“专注分钟数仍保留在统计里”的承诺不一致。

**修复方案：**

引入专注流水账，统计从流水账派生：

```ts
export interface FocusSession {
  id: string;
  startAt: number;
  endAt: number;
  minutes: number;
  todoId?: string;
  /** 快照，任务删除后统计仍可读。 */
  todoTitle?: string;
  tagIds?: string[];
  tagNames?: string[];
}
```

1. 在 `AppState` 增加可选 `focusSessions: FocusSession[]`，带 `schemaVersion` 迁移。
2. 完成专注时写入一条 session；`focusByDay` 继续保留，作为快速聚合缓存。
3. `focusBreakdown` 优先从 session 聚合；没有 session 的旧数据回退到当前逻辑。
4. 删除任务只删除 `todos`，不删除 session。
5. 给 session 数量设上限（如 5000 条），超出时把最旧记录压缩进 `focusByDay`，同时保留按任务聚合的最小字段。

**验收标准：**

- 删除任务后，总时长、按任务、按标签、未打标签统计均不减少。
- 旧备份导入后统计与升级前一致。
- 连续记录一年后数据体积可控。

**测试要求：**

- 删除任务前后 `focusBreakdown` 输出一致。
- 旧数据无 `focusSessions` 时走兼容路径。
- 压缩前后总分钟数不变。

---

## 5. 批次 2：统计正确性

### FIX-08 跨午夜专注按实际日期拆分

**优先级：P2**  
**位置：** `src/store/useAppStore.ts:500-552`、`src/store/useAppStore.ts:554-590`

**问题：**

倒计时和正计时都在结束时调用一次 `todayISO()`，整段时长记到结束日。

例：23:50 开始、00:10 结束的 20 分钟，会全部记到第二天。正计时跨多天误差更大，影响今日、本周、连续天数、热力图和分享图。

**修复方案：**

1. 为倒计时也记录真实开始时间：
   - 运行开始时写入 `startedAt`；
   - 暂停时累计已用秒数，恢复时重置 `startedAt`；
   - 结算时得到 `[startMs, endMs]`。
2. 新增纯函数：

   ```ts
   export function addFocusInterval(
     focusByDay: FocusByDay,
     startMs: number,
     endMs: number,
   ): FocusByDay;
   ```

   按本地日边界拆分，跨越 N 天就写入 N 个日期桶。
3. 正计时结束时调用同一函数，不再只写 `todayISO()`。
4. `finishStopwatch` 的 `minutes` 也按拆分后的分钟数记账，避免四舍五入丢失。

**验收标准：**

- 跨午夜 20 分钟记录分别进入两天，总和仍为 20。
- 跨 3 天的正计时在三个日期桶中都有分钟数。
- 暂停/恢复后时间不重复计算。

**测试要求：**

- 固定 `TZ=Asia/Shanghai` 与 `TZ=America/New_York` 各跑一遍。
- 覆盖 23:59:59、00:00:00、DST 切换日。
- 暂停 30 分钟后恢复，总时长正确。

---

### FIX-09 统计页时间刷新与年度口径统一

**优先级：P2**  
**位置：** `src/components/StatsView.tsx:131-188`、`src/components/StatsView.tsx:202-215`、`src/lib/shareCard.ts:141-153`、`src/lib/stats.ts:225-236`

**问题：**

1. 统计页没有日期变更触发源。停留跨午夜后，今日、本周、热力图、图表桶仍是旧值；memo 依赖不含当前日期。
2. 年度分享图混用两套口径：
   - 柱状图统计滚动近 12 个月；
   - 指标只汇总当前自然年；
   - 日均固定除以 365，未计闰年与实际覆盖天数；
   - 标题写“近 12 个月”，指标却是自然年。

**修复方案：**

1. 新增 `useDayKey()`：
   - 计算距离下一个本地午夜的毫秒数并定时更新；
   - 同时监听 `visibilitychange`，回到前台立即刷新；
   - 返回 `YYYY-MM-DD`。
2. `StatsView` 以 `dayKey` 驱动渲染，并把 `dayKey` 加入所有相关 `useMemo` 依赖。
3. 同一次渲染只取一个 `now`，避免跨午夜混用两天。
4. 年度口径二选一：
   - **推荐：** 统一为滚动近 12 个月。指标、柱状图、热力图、标题全部从 `rangeBars` 汇总；
   - 或统一为自然年，把柱状图也改成 1-12 月。
5. `rangeDays` 改为实际覆盖天数：

   ```ts
   const rangeDays = range === "year"
     ? daysBetween(firstBucketStart, today)
     : bars.length;
   ```

**验收标准：**

- 页面停留跨午夜后，今日数据自动归零，本周数据正确。
- 年度分享图的指标等于柱状图各桶之和。
- 闰年日均除数正确。

**测试要求：**

- 用假时钟把 `now` 固定在 23:59:59 与 00:00:01。
- 构造跨年 12 个月数据，核对指标与柱状图。
- 2 月 29 日场景。

---

## 6. 批次 3：原生边界与生命周期

### FIX-10 文件 IPC 收口、CSP 与最少权限

**优先级：P1（安全边界）**  
**位置：** `src-tauri/src/lib.rs:544-593`、`src-tauri/src/lib.rs:572-583`、`src-tauri/tauri.conf.json:26-28`、`src-tauri/capabilities/default.json:5-23`

**问题：**

- `write_backup(path, content)`、`read_backup(path)`、`write_png(path, base64)` 直接信任前端路径。
- `read_image_data_url` 先 `std::fs::read` 整个文件，再检查 20MB，超大文件可耗尽内存。
- `write_png` 没有解码大小上限。
- CSP 为 `null`。
- `main`、`widget`、`cd-*` 共享同一份权限，小组件也能调用备份读写。

**边界说明：** 目前没有现成 XSS；这是渲染层被控制后的第二道防线缺失，不应描述为“无需前提即可远程利用”。

**修复方案：**

1. 把“选文件”和“读写”合并到 Rust，路径不再由前端提交：

   ```rust
   #[tauri::command]
   fn export_backup(app: AppHandle, content: String) -> Result<Option<String>, String>;

   #[tauri::command]
   fn import_backup(app: AppHandle) -> Result<Option<String>, String>;

   #[tauri::command]
   fn save_png(app: AppHandle, base64: String) -> Result<Option<String>, String>;
   ```

2. 有界读取：

   ```rust
   let meta = std::fs::metadata(&path)?;
   if meta.len() > MAX_BACKUP_BYTES { return Err("文件过大".into()); }
   ```

   图片同样先看 `metadata().len()`，再读取。
3. `write_png` 对 base64 长度和解码后大小都设上限。
4. CSP 改为严格策略，并按实际资源逐步放开：

   ```json
   "csp": "default-src 'self'; img-src 'self' asset: http://asset.localhost data:; style-src 'self' 'unsafe-inline'; connect-src ipc: http://ipc.localhost"
   ```

   开发环境与生产环境分别验证，不要一次把 `script-src` 放开。
5. 拆分 capability：
   - `capabilities/main.json`：主窗口，保留备份、托盘、自启、快捷键。
   - `capabilities/widget.json`：小组件，只保留窗口显示/隐藏/拖动/置顶。
   - `capabilities/countdown.json`：倒数日窗口，只保留自身窗口操作与位置。
6. 在命令内部校验调用窗口 label，拒绝非主窗口调用备份相关命令。

**验收标准：**

- 前端无法再直接读写任意路径。
- 21MB 文件在读取前被拒绝，内存不飙升。
- widget 窗口调用 `export_backup` 返回权限错误。
- 开启 CSP 后主窗口、小组件、倒数日窗口功能正常。

**测试要求：**

- Rust 单测：大小边界、非法路径、非法 base64。
- 手动：三个窗口分别调用被禁命令，确认被拒绝。
- CSP 下完整走一遍导入、导出、背景图、分享图。

---

### FIX-11 窗口生命周期与系统设置对账

**优先级：P1**  
**位置：** `src/main.tsx:21-42`、`src/lib/widget.ts:65-118`、`src/lib/widget.ts:159-174`、`src-tauri/src/lib.rs:105-110`、`src-tauri/src/lib.rs:251-290`、`src/App.tsx:54-65`、`src/components/CountdownWidgetApp.tsx:67-72`

**问题：**

1. 主窗口默认可见，关闭监听与快捷键注册在异步初始化后才执行。启动期间关闭窗口可能销毁主窗，留下隐藏小组件与无 UI 的残留进程。
2. 倒数日窗口没有 `Destroyed` 监听。直接 Alt+F4 后 `pinned` 仍为真，主窗口不会重建。
3. 启动时调用 `setAutoLaunch(settings.autoLaunch)`，会用旧设置覆盖用户在系统里的外部修改。
4. 导入备份或“重置全部数据”只更新 store，不重新注册快捷键、自启、小组件设置。
5. 关闭快捷键/自启失败被包装成 `false`，界面可能显示成功。

**修复方案：**

1. 主窗口初始隐藏：

   ```json
   { "label": "main", "visible": false }
   ```

   `bootstrap` 完成以下步骤后再 `show()`：
   - 加载并校验状态；
   - 注册 `fd://intent`、`fd://state`、关闭监听；
   - 应用系统设置；
   - 启动引擎与托盘同步。

   任一步失败：显示窗口并提示，不允许“后台成功但无界面”。
2. 倒数日窗口创建时注册：

   ```rust
   window.on_window_event(move |event| {
       if matches!(event, WindowEvent::Destroyed) {
           let _ = app.emit_to("main", "fd://countdown-destroyed", id.clone());
       }
   });
   ```

   主窗口收到后把对应 `pinned` 置为 `false`，不触发二次销毁。
3. 新增 `get_auto_launch` 命令，只读 `is_enabled`。启动时读取实际状态并回填，不再用设置值覆盖系统。
4. 新增统一的 `reconcileSystemSettings(settings)`，在启动、导入、重置、切换开关后调用：
   - 快捷键；
   - 开机自启；
   - 小组件置顶/尺寸；
   - 托盘倒计时开关。
5. `setGlobalShortcut`、`setAutoLaunch` 返回结构化结果：

   ```ts
   type ApplyResult = { ok: true; active: boolean } | { ok: false; error: string };
   ```

   失败时保留原 UI 状态并提示，不要“显示已关闭但系统仍开启”。

**验收标准：**

- 启动后 100ms 内关闭主窗口，不会产生无界面残留进程。
- 倒数日窗口 Alt+F4 后，主界面图钉状态变为未置顶，可重新钉选。
- 在系统设置里关闭自启后重启应用，设置页显示实际为关闭。
- 导入关闭快捷键的备份后，旧快捷键立即失效。

**测试要求：**

- 手动：启动竞态、Alt+F4、托盘唤回、快捷键占用、自启外部变更。
- 自动化：Windows 上可用 tauri-driver 或脚本模拟窗口关闭事件。

---

### FIX-12 倒数日 ID 唯一化与路由安全

**优先级：P2**  
**位置：** `src-tauri/src/lib.rs:49-58`、`src-tauri/src/lib.rs:251-290`、`src/lib/env.ts:15-24`、`src/store/defaults.ts:320-345`

**问题：**

- `countdown_label` 把非法字符统一替换为 `-`，`a/b` 与 `a b` 会映射到同一个窗口标签。
- 路由 `format!("index.html#/cd/{id}")` 未编码 ID。
- `countdownWidgetId` 直接 `decodeURIComponent`，非法 `%` 会抛异常，入口终止。
- `isWidgetWindow` 使用 `includes("/widget")`，`#/foo/widget` 也会被误判，主计时引擎不启动。
- 导入不校验 ID，碰撞与非法字符都可能进入系统。

**修复方案：**

1. 导入与新建统一限制：

   ```ts
   const COUNTDOWN_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
   ```

2. 导入时查重，重复直接拒绝或重新分配 ID（推荐拒绝并提示）。
3. Rust 端 `countdown_label` 返回 `Result`，不静默替换；对不在白名单的 ID 拒绝创建。
4. 路由使用编码：

   ```rust
   let route = format!("index.html#/cd/{}", urlencoding::encode(&id));
   ```

5. 前端严格解析：

   ```ts
   const match = window.location.hash.match(/^#\/cd\/([A-Za-z0-9_-]+)$/);
   if (!match) return null;
   return match[1];
   ```

   `isWidgetWindow` 改为 `hash === "#/widget"`。
6. 解析失败时渲染错误页，而不是白屏。

**验收标准：**

- 导入 `a/b` 与 `a b` 被拒绝或得到唯一 ID，不会共用一个窗口。
- `#/cd/%` 不崩溃，显示可读错误。
- `#/foo/widget` 不再被识别为小组件。

**测试要求：**

- Rust 单测：`countdown_label` 碰撞与非法字符。
- 前端单测：hash 解析、非法编码、大小写。

---

### FIX-13 Rust 颜色解析不得 panic

**优先级：P2**  
**位置：** `src-tauri/src/lib.rs:352-361`、`src-tauri/Cargo.toml:41-45`

**问题：**

`parse_hex_color` 只检查 `hex.len() == 6`，随后按字节切片。六字节的非 ASCII 字符串（如 `aéxxx`）会在 UTF-8 字符内部切片并 panic。发布配置 `panic = "abort"` 会直接终止进程。

**修复方案：**

```rust
fn parse_hex_color(value: &str) -> (u8, u8, u8) {
    let hex = value.trim().trim_start_matches('#');
    if hex.len() != 6 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return (247, 74, 44);
    }
    let channel = |range: std::ops::Range<usize>| {
        u8::from_str_radix(&hex[range], 16).unwrap_or(255)
    };
    (channel(0..2), channel(2..4), channel(4..6))
}
```

**验收标准：**

- `aéxxx`、`###fff`、`１２３４５６` 均返回默认色，不 panic。
- 正常 `#2563eb` 解析正确。

**测试要求：**

Rust 单测覆盖：合法大小写、带/不带 `#`、非 ASCII、长度不足/过长、空串。

---

## 7. 批次 4：任务与交互正确性

### FIX-14 子步骤不变量与每日任务迁移

**优先级：P2**  
**位置：** `src/store/useAppStore.ts:202-233`、`src/store/useAppStore.ts:255-270`、`src/store/defaults.ts:202-218`

**问题：**

1. `addStep` 向已完成任务添加未勾步骤后，父任务仍为完成。
2. `removeStep` 删除最后一个未完成步骤后，即使剩余步骤全完成，父任务也不会自动完成。
3. `toggleStep` 的完成规则只在这一条路径生效，新增/删除路径不一致。
4. 旧版每日任务 `done = true` 但缺少数值 `doneAt` 时，`rolloverRepeats` 永远不重置。

**修复方案：**

1. 提取统一函数：

   ```ts
   function withStepState(todo: Todo): Todo {
     if (todo.steps.length === 0) return todo;
     const allDone = todo.steps.every((s) => s.done);
     if (allDone === todo.done) return todo;
     return {
       ...todo,
       done: allDone,
       doneAt: allDone ? (todo.doneAt ?? Date.now()) : undefined,
     };
   }
   ```

2. `addStep`、`removeStep`、`toggleStep` 都经过该函数。
3. 明确产品语义并写入测试：
   - 向已完成任务添加未完成步骤 → 任务重新打开；
   - 删除最后未完成步骤 → 任务完成；
   - 删除所有步骤 → 保持原完成状态，不自动翻转。
4. 每日任务迁移：
   - `repeat === "daily" && done && doneAt` 不是数字 → 视为历史完成，重开一次；
   - 迁移只在 `schemaVersion < 2` 时执行，避免每天重开。

**验收标准：**

- 三条路径的完成状态一致。
- 旧数据中的每日任务第二天恢复正常。
- 已完成任务添加步骤后立即显示未完成。

**测试要求：**

- 表驱动测试：步骤数量 0/1/多，done 组合，新增/删除/勾选三条路径。
- 迁移测试：有/无 `doneAt`、当天/跨天。

---

### FIX-15 中文输入法确认不得误提交

**优先级：P2**  
**位置：** `src/components/TodoView.tsx:192-196`、`src/components/TodoView.tsx:562-575`、`src/components/CountdownView.tsx:603-607`

**问题：**

Enter 快捷提交没有检查 `isComposing`。中文、日文用户按 Enter 选词时会直接新增任务/子步骤/倒数日并清空输入。

**修复方案：**

```ts
const isImeEnter = (event: React.KeyboardEvent) =>
  event.nativeEvent.isComposing || event.keyCode === 229;

const onEnter = (event: React.KeyboardEvent) => {
  if (event.key !== "Enter" || isImeEnter(event)) return;
  submit();
};
```

应用到所有 Enter 提交入口；搜索框、重命名等同样检查。

**验收标准：**

- 微软拼音、搜狗输入法下按 Enter 选词不会提交。
- 组合输入结束后再按 Enter 正常提交。

**测试要求：**

- 组件测试模拟 `compositionstart` → `keydown Enter` → `compositionend`。
- 手动在 Windows 中文输入法下走一遍任务、子步骤、倒数日。

---

### FIX-16 弹窗焦点与 Escape 分层

**优先级：P2**  
**位置：** `src/components/ui.tsx:123-134`、`src/components/PomodoroView.tsx:384-395`、`src/components/CountdownView.tsx:402-408`、`src/components/DateWheel.tsx:152-162`

**问题：**

1. 倒数日编辑器和日期滚轮都监听 `window` 的 Escape。打开滚轮后按 Escape，会同时关闭滚轮和整个编辑器，丢失草稿。
2. `ConfirmDialog` 的聚焦 effect 依赖 `onCancel`。`PomodoroView` 每次渲染创建新回调，而页面每 250ms 更新，焦点会被反复拉回确认键。

**修复方案：**

1. `ConfirmDialog`：
   - 聚焦 effect 只依赖 `open`；
   - `onCancel` 存入 ref，键盘监听读取 ref；
   - 增加 Tab 焦点圈定；
   - 关闭后把焦点还给触发元素。
2. 弹窗层级：
   - 日期滚轮打开时，在捕获阶段处理 Escape 并 `stopImmediatePropagation()`；
   - 或引入轻量 `ModalStack`，只有栈顶消费 Escape。
3. 背景点击关闭只对最顶层生效。

**验收标准：**

- 日期滚轮按 Escape 只关滚轮，编辑器保留。
- 计时页确认框可以稳定 Shift+Tab 到“留在本轮”，不会跳回。
- 关闭弹窗后焦点回到触发按钮。

**测试要求：**

- 组件测试：嵌套弹窗 Escape、Tab 循环、高频重渲染下焦点稳定。
- 手动：键盘完整走一遍确认框。

---

### FIX-17 小组件位置必须落盘最后一次移动

**优先级：P2**  
**位置：** `src/components/WidgetApp.tsx:64-84`、`src/components/CountdownWidgetApp.tsx:36-58`

**问题：**

位置保存使用 400ms 防抖，但锁定、取消钉选、组件卸载时只 `clearTimeout`，不 flush，最后一次移动会丢失。

**修复方案：**

```ts
const latest = useRef<Point | null>(null);
const flush = () => {
  if (latest.current) updateSettings({ widgetPos: latest.current });
  latest.current = null;
};

onWidgetMoved((pos) => {
  latest.current = pos;
  window.clearTimeout(debounce);
  debounce = window.setTimeout(flush, 400);
});

return () => {
  window.clearTimeout(debounce);
  flush();
  unlisten?.();
};
```

倒数日组件同理，注意在 `pinned` 变为 false 前 flush。

**验收标准：**

- 拖动后 400ms 内锁定/取消钉选，位置仍被保存。
- 重启后恢复到最后一次位置。

**测试要求：**

- 手动：快速拖动后立即锁定、取消钉选、关闭窗口。
- 单元测试：debounce 清理时调用 flush。

---

### FIX-18 可访问性、触屏拖放与窄屏布局

**优先级：P2/P3**  
**位置：**

- `src/components/ui.tsx:64-90`（Toggle 无可访问名）
- `src/components/SettingsView.tsx:341-372`（滑杆无标签）
- `src/index.css:272-280`（`outline: none` 无替代焦点样式）
- `src/components/TodoView.tsx:447-475`（操作按钮仅 hover 可见）
- `src/components/TodoView.tsx:498-514`（仅 HTML5 drag）
- `src/components/PomodoroView.tsx:235-274`（窄屏按钮行）

**问题：**

- 开关、滑杆缺少可访问名称，读屏无法识别。
- 全局移除焦点轮廓，键盘用户看不到焦点。
- 任务操作按钮只在鼠标悬停时显示，键盘聚焦时仍透明。
- 子步骤仅支持 HTML5 drag，触屏与键盘无法排序。
- 360px 宽度下正计时三个按钮可能横向溢出。

**修复方案：**

1. `Toggle` 增加 `aria-label={label}`；滑杆用 `aria-labelledby` 关联可见文本。
2. 焦点样式：

   ```css
   input[type="range"]:focus-visible {
     outline: 2px solid var(--fd-brand);
     outline-offset: 2px;
   }
   ```

3. 操作按钮：

   ```html
   class="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
   ```

4. 拖放改用 Pointer Events，并补“上移/下移”按钮；键盘可用。
5. 正计时操作行加 `flex-wrap justify-center gap-2`，或在 `sm` 以下改为两行。

**验收标准：**

- 只用键盘可以完成新增、完成、排序、打开弹窗。
- 读屏能读出每个开关和滑杆的名称与当前值。
- 360px 宽度无横向滚动。
- 触屏可以排序子步骤（需真机验证）。

**测试要求：**

- Playwright：Tab 顺序、焦点可见、按钮可见性。
- 手动：Android 平板/手机、Windows 125%/150% 缩放。

---

## 8. 批次 5：低优先级与长期维护

### FIX-19 资源释放、导出反馈与文档一致性

**优先级：P3**  
**位置与修复：**

| 问题 | 位置 | 修复 |
|---|---|---|
| 停止噪音后 `AudioContext` 仍运行 | `src/lib/noise.ts:214-227` | 渐隐结束后 `suspend`；页面卸载时 `close` 并清空单例；恢复播放时 `resume` 或重建 |
| 浏览器导出可能假成功并泄漏 Blob URL | `src/lib/shareCard.ts:420-428`、`src/components/StatsView.tsx:202-215` | 检查 `window.open` 返回值；失败时提示并 `revokeObjectURL`；成功后在加载后回收 |
| 连续专注天数最多 400 天 | `src/lib/stats.ts:43-57` | 用记录日期数作为安全上限，循环到首个断档 |
| 托盘进度环同分钟不更新 | `src/lib/trayTooltip.ts:56-63` | `iconKey` 加入量化后的 `progress` |
| 统计清洗接受无效日期与负数 | `src/store/defaults.ts:244-255` | 真实日期往返校验，`minutes/count` 非负有限 |
| README 版本与前置条件过期 | `README.md:164`、`README.md:185-192` | Node 改为 `>=22.12`，Rust 版本按实际 MSRV 更新，示例版本改为通用占位 |
| README 声称支持备注但界面不能编辑 | `README.md:67`、`src/components/CountdownView.tsx:361,725` | 新增/编辑增加备注字段，或删除文档声明 |

**验收标准：**

- 停止噪音 1 秒后 `AudioContext.state === "suspended"`。
- 弹窗被拦截时提示失败，不显示“已打开”。
- 500 天连续记录返回 500。
- 文档中的版本与命令可直接复制执行。

---

## 9. 统一设计决策

以下决策用于避免“一个补丁修一个洞”：

### A. 边界校验只做一次

- 所有外部输入（备份、IPC、localStorage、旧数据）统一进入 `parseBackup` / `sanitizeState`。
- UI 的输入限制只负责体验，不承担安全职责。
- 校验失败返回结构化错误，调用方决定拒绝还是回退默认值。

### B. 状态只有一个写者

- 主窗口是唯一持久化写者。
- 其他窗口发送 intent，不直接改 `AppState`。
- 所有状态消息带 `revision`，旧消息丢弃。
- 这是解决多窗口丢失的根本方案；`revision` 单独使用只能降低概率。

### C. 历史与当前实体分离

- 任务、标签是可变的当前实体。
- 专注记录是不可变的历史事实，必须带标题/标签快照。
- 统计从历史事实派生，不从当前任务派生。

### D. 系统副作用统一对账

新增一个入口：

```ts
async function reconcileSystemSettings(settings: Settings): Promise<ApplyResult>;
```

- 启动时只读取系统状态；
- 用户操作时写入；
- 导入/重置后对账；
- 返回实际状态，UI 以系统状态为准。

### E. 时间只有一个来源

- 渲染层使用 `useDayKey()` 或单一 `now`；
- 统计函数接受显式 `now` 参数，不在深处调用 `new Date()`；
- 跨午夜记录按区间拆分，不按结束日归档。

---

## 10. 回归测试矩阵

| 模块 | 新增测试 | 覆盖问题 |
|---|---|---|
| 备份校验 | `tests/backup.test.ts` | FIX-03 |
| 设置边界 | `tests/settings.test.ts` | FIX-04 |
| 持久化 | `tests/persist.test.ts` | FIX-05 |
| 跨窗口 | `tests/sync.test.ts` + 双窗口脚本 | FIX-06 |
| 专注流水 | `tests/focus.test.ts` | FIX-07、FIX-08 |
| 统计口径 | `tests/stats.test.ts` 扩展 | FIX-09 |
| 路由 | `tests/route.test.ts` | FIX-12 |
| 日期/农历 | `tests/date.test.ts` 扩展 | FIX-08、FIX-19 |
| Rust 工具函数 | `src-tauri/src/lib.rs` 单测扩展 | FIX-13 |
| 组件交互 | Playwright / Testing Library | FIX-15、FIX-16、FIX-18 |
| 原生生命周期 | tauri-driver 脚本 | FIX-11、FIX-17 |

必须在 CI 中运行的部分：

- `npm run test:logic`
- `cargo test --locked`
- `cargo clippy -- -D warnings`
- `npm run build`

建议按 nightly 或手动触发运行：

- Windows 构建冒烟
- Android release 签名校验
- 多窗口并发脚本

---

## 11. 手动回归清单

发版前至少执行：

- [ ] 新增任务 → 立即托盘退出 → 重启，任务仍在。
- [ ] 主窗口与小组件同时操作，双方修改都保留。
- [ ] 23:59 开始 20 分钟专注，跨午夜后两天统计总和正确。
- [ ] 导入损坏备份、缺字段备份、重复 ID 备份，均被拒绝且不崩溃。
- [ ] 导入零时长 + 自动开始备份，不产生循环。
- [ ] 删除有专注记录的任务，统计不减少。
- [ ] 倒数日窗口 Alt+F4，主界面图钉状态同步。
- [ ] 启动后立刻关闭主窗口，任务管理器无残留进程。
- [ ] 系统设置中修改开机自启，重启应用后显示实际状态。
- [ ] 中文输入法下回车选词不误提交。
- [ ] 嵌套弹窗 Escape 只关闭最上层。
- [ ] 360px 宽度、125%/150% 缩放无横向溢出。
- [ ] Android release APK 可覆盖安装，签名一致。

---

## 12. 发布与回滚

1. 数据迁移前提示用户导出备份。
2. `schemaVersion` 只增不减；新版本必须能读旧版本。
3. 旧版本读到新字段应忽略，不崩溃。
4. 每个批次单独发版，避免一次引入多个不可回滚的迁移。
5. 保留上一版安装包与对应备份，出现数据问题时优先恢复备份而不是降级程序。

---

## 13. 验证命令

```bash
# 前端
npm ci
npm run build
npm run test:logic

# Rust
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo clippy --locked --manifest-path src-tauri/Cargo.toml -- -D warnings

# 依赖与供应链
npm audit --registry=https://registry.npmjs.org
cargo audit --manifest-path src-tauri/Cargo.toml

# 版本一致性
node -p "require('./package.json').version"
node -p "require('./src-tauri/tauri.conf.json').version"
grep -m1 '^version' src-tauri/Cargo.toml
```

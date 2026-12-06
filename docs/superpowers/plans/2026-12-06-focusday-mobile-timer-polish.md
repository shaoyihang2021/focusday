# FocusDay 交互与移动端优化实施计划

**目标：** 修复番茄钟预设联动与重置语义，支持倒数日排序，统一颜色选中态，并优化移动端新建入口与应用图标。

**技术栈：** React 19 + Zustand + Tailwind 4 + Tauri 2；测试使用 `node --experimental-strip-types --test`。

**验证基线：** `npm run test:logic`（当前 53 项）、`npm run build`（tsc + vite）。

---

## Task 1：番茄钟页编辑时长不影响预设

**文件：**
- `src/store/useAppStore.ts`（`updateSettings`，约 L324）
- `src/components/PomodoroView.tsx`（`setMinutes`，约 L110）
- `tests/store.test.ts`

**改动：**
1. `Actions.updateSettings` 增加可选参数：`options?: { rememberPreset?: boolean }`，默认 `true`。
2. 仅当 `rememberPreset !== false` 且编辑了 `workMin/shortMin/longMin` 时调用 `rememberPresetEdit`。
3. 番茄钟页 `setMinutes` 调用 `updateSettings(patch, { rememberPreset: false })`；设置页保持默认。

**测试：**
- 经典预设激活时，`updateSettings({ workMin: 30 }, { rememberPreset: false })` → `settings.workMin=30`，`presetValues.classic.workMin=25`。
- 不传选项时 → `presetValues.classic.workMin=30`。

**验收：** 番茄钟页改时长后切换预设再切回，预设值恢复；设置页改时长会写回预设。

---

## Task 2：撤销按钮重置回合进度

**文件：**
- `src/store/useAppStore.ts`（`resetTimer`，约 L436）
- `tests/store.test.ts`

**改动：** `resetTimer` 在重置时钟的同时将 `timer.round` 归零，并保持 `running=false`、`endAt/startedAt=null`。

**测试：** `round=2` 时调用 `resetTimer()` → `round=0`、`remaining` 等于当前模式初始时长。

**验收：** 底部进度条与 “x/N 后进入长休息” 在撤销后从 0 开始。

---

## Task 3：倒数日卡片顺序编辑

**文件：**
- `src/types.ts`（`Countdown` 增加 `order?: number`）
- `src/store/defaults.ts`（清洗 `order`，仅接受有限数字）
- `src/store/useAppStore.ts`（新增 `setCountdownOrder(ids: string[])`）
- `src/components/CountdownView.tsx`
- `tests/countdown.test.ts` 或 `tests/store.test.ts`

**改动：**
1. `Countdown.order?: number`，导入时保留有限数字。
2. Store action `setCountdownOrder(ids)`：按传入顺序给每条倒数日写入 `order = index`。
3. CountdownView 增加 `sorting` 状态与“排序”切换按钮；排序模式下每张卡片显示上移/下移按钮（`ChevronUp`/`ChevronDown`），点击后交换相邻项并调用 `setCountdownOrder`。
4. 列表排序：`pinned` 优先；同组内若存在 `order` 则按 `order`，否则沿用现有日期排序。
5. 移动端同样可用（按钮尺寸 ≥ 32px）。

**测试：** 调用 `setCountdownOrder(["b","a"])` 后 `b.order=0`、`a.order=1`。

**验收：** 点击排序可调整卡片上下顺序，刷新/重启后保持。

---

## Task 4：统一颜色选中态

**文件：**
- 新建 `src/components/ColorSwatch.tsx`
- `src/components/CountdownView.tsx`（`ColorPicker`，约 L47）
- `src/components/SettingsView.tsx`（主题配色，约 L429）

**设计：**
- 外层按钮固定 `h-6 w-6`（设置页可用 `h-7 w-7`，但同组一致），圆环/实心圆同尺寸。
- 未选中：整圆填充颜色。
- 选中：外圈为 2px 同色圆环（`border-2`），内部 10–12px 同色实心小圆；外层尺寸与未选中一致，不使用 `scale`。
- 通过 `style={{ borderColor, backgroundColor }}` 传色，避免 Tailwind 动态类。

**验收：** 倒数日标记色与设置页主题配色选中态一致；选中不改变圆的大小。

---

## Task 5：移动端新建入口收进“+”

**文件：**
- `src/components/CountdownView.tsx`
- `src/components/TodoView.tsx`
- 可复用 `src/components/ui.tsx` 的 `Card`，弹层参考 `ConfirmDialog` 的 portal 结构

**改动：**
1. 使用 `useMediaQuery("(max-width: 767px)")` 判断移动端。
2. 移动端隐藏页面内联新建表单；在内容区顶部右侧显示圆形“+”按钮。
3. 点击“+”打开二级弹层（fixed overlay + `createPortal`），表单放入弹层；提交成功后关闭弹层。
4. 桌面端保持现有内联表单。
5. 主页仅显示已添加卡片。

**验收：** 360px 宽度下，倒数日/待办页面首屏只看到卡片与右上角“+”；新建通过弹层完成。

---

## Task 6：移动端应用图标与桌面一致

**文件：**
- `src-tauri/icons/**`（新增 `android/`、`ios/` 生成物）
- `.github/workflows/android.yml`（如 `android init` 不自动使用生成图标，则追加复制步骤）

**改动：**
1. 以 `src-tauri/icons/icon.png` 为源运行 `npx tauri icon src-tauri/icons/icon.png`。
2. 检查 `src-tauri/gen/android/app/src/main/res/mipmap-*` 是否与 `icons/android/*` 一致；不一致则在 `android init` 后复制。
3. 提交生成物，确保 CI 每次初始化都使用同一套图标。

**验收：** Android 启动器图标与 Windows 应用图标一致。

---

## Task 7：验证与提交

1. `npm run test:logic` 全绿（新增用例）。
2. `npm run build` 通过。
3. `node scripts/verify-release-version.mjs` 仍匹配当前版本。
4. 使用 GitHub Issue 记录任务清单；完成后按任务拆分提交并推送 `main`。

## 风险与约定

- 不引入拖拽库，使用上下移动按钮，避免新增依赖与移动端兼容问题。
- 不改变 `completed` 统计语义；Task 2 只重置当前回合计数。
- 颜色选中态不使用 `scale`/`ring` 类，确保尺寸完全一致。
- 移动端断点统一使用 `max-width: 767px`，与 `md` 一致。

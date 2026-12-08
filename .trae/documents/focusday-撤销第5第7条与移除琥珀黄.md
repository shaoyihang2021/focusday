# FocusDay 撤销第 5、第 7 条 + 移除琥珀黄 修复计划

## 摘要

针对 v0.19.0 引入的三处问题做定向修复（用户：**只改这三处，其他保留**）：

1. **撤销第 5 条**：手机端快速预设竖排导致设置页大量行项目左对齐。恢复「上一版」的行布局（标签在左、控件在右，单行），并把「外观（显示设置）」整块移到设置页**最上一栏**。
2. **撤销第 7 条（图标部分）+ 修补跟随系统**：「跟随系统」图标改回原来的显示器图标；修复 `跟随系统` 切换后不生效的真实缺陷。
3. **移除「琥珀黄」**：从主题配色中删除琥珀黄，保留橘色（默认）及其它颜色。

> 第 1、2、3、4、6、8、9 条以及第 10 条的「橘色默认」全部保留，不动。

---

## 现状分析（已核对 v0.19.0 代码）

### 第 5 条相关
- `src/components/SettingsView.tsx` 的 `Row`（第 52–64 行）当前为手机端上下堆叠：
  `<div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">`，
  控件容器为 `flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end`。
  手机端是 `flex-col` + 默认 `align-items: stretch`，控件容器铺满且 `justify-start` → **所有步进器/按钮左对齐**。
- 快速预设行（第 197 行）额外包了一层
  `<div className="flex flex-col items-end gap-1.5 sm:flex-row sm:flex-wrap sm:justify-end">`，
  在手机上形成一个左置、内部右对齐的竖排块，主观上放大「左对齐」的观感。
- `外观` Section（第 453–471 行）目前位于设置页靠后（在「启动与后台」之后）。

### 第 7 条相关
- `src/components/ThemeToggle.tsx` 第 11–39 行：自定义 `SunMoonSlash` 作为 `system` 图标。
- `src/lib/theme.ts`：
  - `applyTheme(mode)` → `applyWindowTheme(dark)`（第 25–34 行）；
  - `applyWindowTheme(dark)` 调用 `getCurrentWindow().setTheme(dark ? "dark" : "light")`（第 15–23 行）。
  - **根因**：即使模式是 `system`，也把原生窗口主题强制设为具体 `light`/`dark`，导致 WebView 的 `prefers-color-scheme` 被钉死；此后切换到「跟随系统」时 `resolveDark("system")` 读到的是被钉死的值，且系统切换不再联动 → 「跟随系统」不生效。
  - `src/main.tsx` 第 24 行已注册 `watchSystemTheme`，逻辑本身没问题，问题在“强制具体主题”。

### 第 10 条（琥珀黄）相关
`amber` 出现在：
- `src/types.ts:12`（`Accent` 联合类型）
- `src/store/defaults.ts:65`（`ACCENTS` 数组）
- `src/components/SettingsView.tsx:78`（`ACCENT_SWATCH`：`{ value: "amber", label: "琥珀黄", color: "#ff9500" }`）
- `src/index.css:107–116`（`:root[data-accent="amber"]` 与 `.dark[data-accent="amber"]`）
- ⚠️ `src/components/TodoView.tsx:43` 的 `text-amber-500` 是**优先级颜色**，与主题色无关，**不得删除**。
- `tests/` 仅断言 orange，无 amber 断言；`backup.ts` 用 `ACCENTS` 白名单，删 amber 后旧数据 `amber` 会自动回落到默认 orange（`sanitizeState` 已处理）。

---

## 改动清单

### 1) `src/components/SettingsView.tsx` — 恢复单行行布局（撤销第 5 条）

把 `Row` 改回单行：标签在左、控件在右。

```tsx
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}
```

要点：
- 删除 `flex-col` 与 `sm:` 方向切换，双端均为单行；
- 控件容器固定 `justify-end`（右侧对齐），去掉 `sm:shrink-0` 以免窄屏溢出，`flex-wrap` 保留以便换行。

### 2) `src/components/SettingsView.tsx` — 快速预设行回到内联（撤销第 5 条）

把第 197 行的外层包裹由竖排块改为内联、右对齐：

```tsx
<div className="flex flex-wrap items-center justify-end gap-1.5">
  {TIMER_PRESETS.map(...)}   {/* 按钮保持不变 */}
  <button ...重置按钮... />   {/* 第 8 条：重置按钮保留 */}
</div>
```

即把 `flex flex-col items-end gap-1.5 sm:flex-row sm:flex-wrap sm:justify-end` → `flex flex-wrap items-center justify-end gap-1.5`。

### 3) `src/components/SettingsView.tsx` — 「外观」移到设置页最上一栏

- 将 `<Section icon={<Palette size={16} />} title="外观">…</Section>` 整块（含「主题」Row 与「主题配色」Row）移动到组件返回的根 `<div>` 内**第一个** Section（即「时长预设」之前）。
- 其余 Section 顺序不变。
- 不改动该 Section 内部逻辑（主题行仍用 `<ThemeToggle value={settings.theme} onChange={setTheme} labels />`）。

### 4) `src/components/SettingsView.tsx` — 白噪音 3 列适配单行

因 Row 恢复单行，手机端声音类型网格不再需要 `w-full`（否则会与左侧标签争宽）：

- 第 348 行 `<div className="grid w-full grid-cols-3 gap-1.5 sm:w-auto">`
  → `<div className="grid grid-cols-3 gap-1.5">`
- **保留**：手机端仍是 3 列 × 2 行、无灰色圆角底衬（第 6 条不变）；桌面端仍用 `Segmented`。

### 5) `src/components/ThemeToggle.tsx` — 跟随系统图标改回显示器（撤销第 7 条图标）

- 删除自定义 `SunMoonSlash` 组件（第 6–33 行）。
- 顶部从 `lucide-react` 导入 `Monitor`：`import { Monitor, Moon, Sun } from "lucide-react";`
- `OPTIONS` 的 system 项改回：
  ```ts
  { value: "system", label: "跟随系统", Icon: Monitor },
  ```
- `labels` prop 保留（设置页仍使用带文字的模式）。
- 图标类型保持 `ComponentType<{ size?: number }>`（`Monitor` 可赋值，无需改类型）。

### 6) `src/lib/theme.ts` — 修复「跟随系统」不生效

把「强制具体主题」改为「system 时交还系统控制」：

```ts
async function applyWindowTheme(mode: ThemeMode): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    // system 模式传 null，让原生窗口/WebView 跟随系统，避免钉死 prefers-color-scheme。
    await getCurrentWindow().setTheme(mode === "system" ? null : mode);
  } catch (err) {
    console.warn("[focusday] failed to set window theme", err);
  }
}

export function applyTheme(mode: ThemeMode): void {
  const dark = resolveDark(mode);
  document.documentElement.classList.toggle("dark", dark);
  void applyWindowTheme(mode);   // 传 mode 而非 dark
  try {
    localStorage.setItem("fd-theme", mode);
  } catch {
    /* ignore */
  }
}
```

说明：`@tauri-apps/api/window` 的 `setTheme(theme: Theme | null)` 接受 `null`（= 跟随系统）。`resolveDark`、`watchSystemTheme`、`main.tsx` 均已正确，无需改动。

### 7) 移除「琥珀黄」

- `src/types.ts:12`：`export type Accent = "tomato" | "ocean" | "violet" | "forest" | "orange";`
- `src/store/defaults.ts:65`：`export const ACCENTS: Accent[] = ["tomato", "ocean", "violet", "forest", "orange"];`
- `src/components/SettingsView.tsx:78`：删除 `{ value: "amber", label: "琥珀黄", color: "#ff9500" },`
- `src/index.css:107–116`：删除 `:root[data-accent="amber"] { … }` 与 `.dark[data-accent="amber"] { … }` 两段。
- 不动：`TodoView.tsx` 的 `text-amber-500`（任务优先级颜色）、`TAG_COLORS` 中的 `#ff9500`（标签色板，与主题色无关）。

---

## 假设与决策

- **「上一版那种」= 单行布局（标签左、控件右）**：依据用户明确反馈「下面很多设置项左对齐了」并要求回到上一版；若实测个别超宽控件在手机端偏挤，用 `flex-wrap` 自然换行，不额外引入断点。
- **第 7 条只改「图标 + 跟随系统逻辑」**，不把深浅色切换恢复到手机顶栏（用户未要求「完全撤销」，只要求图标复原并修好跟随系统）。设置页主题行继续用 `ThemeToggle`（带文字）。
- **「删除黄色」= 删除「琥珀黄」主题色**，橘色仍为默认；不删除任何非主题的黄色（优先级/标签色）。
- 不新增依赖、不改数据结构、不改备份格式（`ACCENTS` 白名单自动兼容旧 `amber` 数据 → 回落到 orange）。

---

## 验证

1. **构建**：`npm run build`（`tsc --noEmit && vite build`）通过。
2. **逻辑测试**：`npm run test:logic` 全绿（60 条，含默认 orange 断言）。
3. **手动 / Playwright 双端核对**（桌面 1280×800 模拟 Tauri；手机 390×844 Android UA）：
   - 设置页**第一栏为「外观」**；主题行含 浅色 ☀ / 深色 ☾ / 跟随系统 🖥（**显示器图标**）。
   - 主题配色只剩 5 个色块，**无琥珀黄**，橘色默认选中。
   - 手机设置页各行（专注/短休息/长休息/长休息间隔/目标/白噪音等）为**单行、控件靠右**，无整体左对齐。
   - 白噪音手机端仍为 3 列 × 2 行、无灰底圆角容器。
   - 快速预设仍为内联右对齐，且保留「重置」按钮。
   - **跟随系统生效**：系统深色时选「跟随系统」→ 界面变深色；切换系统浅色 → 界面随之变浅（桌面 Tauri 下验证 `setTheme(null)` 生效）。
   - 侧栏 logo、顶栏（桌面排序按钮 / 手机加号）、待办展开图标常显、手机过渡动画等**保持原样**。
4. **回归**：切换主题色（含橘色）、切换深浅色、导入含 `accent:"amber"` 的旧备份 → 回落为橘色且不报错。

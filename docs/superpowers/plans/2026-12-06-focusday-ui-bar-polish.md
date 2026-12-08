# FocusDay 界面 bar 与移动端打磨 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把倒数日排序与新建入口收敛到顶部「界面 bar」、统一双端图标与主题色默认橘色、修复移动端设置布局并增加微动效。

**Architecture:** 顶部 header（App.tsx）作为双端共享的「界面 bar」承载视图相关动作（桌面：排序；手机：新建＋），通过把局部 state 上提到 App 并以 props 下发给 CountdownView / TodoView 来解耦。主题色走 `data-accent` CSS 变量方案，新增橘色只需扩类型 + 默认值 + CSS 块。移动端动效用纯 CSS keyframe，不引入新依赖。

**Tech Stack:** React 19 + TypeScript + Tailwind v4（`@theme` / `@utility`）+ Zustand；lucide-react 图标；Vite。

---

## 需求 → 任务映射

| # | 需求 | 端 | 任务 |
|---|------|----|------|
| 1 | 倒数日排序按钮放进界面 bar | 桌面 | Task B / C |
| 2 | 新建加号放进界面 bar | 手机 | Task B / D |
| 3 | 待办展开图标始终显示 | 双端 | Task D |
| 4 | 加一点过渡动画 | 手机 | Task I |
| 5 | 时长预设三按钮不能同行则各居一行右对齐 | 手机 | Task F |
| 6 | 声音类型按钮前3后3两行、去掉灰色底衬 | 手机 | Task F |
| 7 | 深浅色切换手机端只在设置显示；跟随系统图标换日月+斜杠 | 手机/双端 | Task B / G |
| 8 | 快速预设单独重置按钮 | 双端 | Task E / F |
| 9 | 界面里 FocusDay 图标改为圆角方形 | 双端 | Task H |
| 10 | 主题色加橘色并设为默认 | 双端 | Task A |

---

## Task A: 新增橘色主题色并设为默认

**Files:**
- Modify: `src/types.ts` (`Accent` union)
- Modify: `src/store/defaults.ts` (`ACCENTS` 数组 + `defaultSettings.accent`)
- Modify: `src/index.css` (新增 `[data-accent="orange"]` 亮/暗块)
- Modify: `index.html` (首屏防闪脚本默认 accent 由 `ocean` 改 `orange`)
- Modify: `src/components/SettingsView.tsx` (`ACCENT_SWATCH` 加橘色)
- Test: `tests/defaults.test.ts`（新增断言默认 accent 为 orange、sanitize 接受 orange）

**橘色色值（与品牌 logo 橙红梯度协调，取中段橘）：**
- 浅色：`--fd-brand: #ff7a00`，`--fd-brand-deep: #cc5500`，`--fd-brand-soft: rgba(255, 122, 0, 0.14)`
- 深色：`--fd-brand: #ff8a1f`，`--fd-brand-deep: #ffb347`，`--fd-brand-soft: rgba(255, 138, 31, 0.18)`

- [ ] **Step 1: 扩 `Accent` 类型** — `src/types.ts` 第 12 行改为
  ```ts
  export type Accent = "tomato" | "ocean" | "violet" | "forest" | "amber" | "orange";
  ```
- [ ] **Step 2: 改默认值与白名单** — `src/store/defaults.ts`
  - `defaultSettings` 中 `accent: "ocean"` → `accent: "orange"`
  - `ACCENTS` 数组追加 `"orange"`：`["tomato", "ocean", "violet", "forest", "amber", "orange"]`
- [ ] **Step 3: 加 CSS 变量块** — `src/index.css` 中 `tomato` 块之后追加：
  ```css
  :root[data-accent="orange"] {
    --fd-brand: #ff7a00;
    --fd-brand-deep: #cc5500;
    --fd-brand-soft: rgba(255, 122, 0, 0.14);
  }
  .dark[data-accent="orange"] {
    --fd-brand: #ff8a1f;
    --fd-brand-deep: #ffb347;
    --fd-brand-soft: rgba(255, 138, 31, 0.18);
  }
  ```
- [ ] **Step 4: 首屏防闪默认值** — `index.html` 内联脚本 `localStorage.getItem("fd-accent") || "ocean"` → `|| "orange"`
- [ ] **Step 5: 设置页色板加橘色** — `SettingsView.tsx` 的 `ACCENT_SWATCH` 数组追加：
  ```ts
  { value: "orange", label: "橘色", color: "#ff7a00" },
  ```
- [ ] **Step 6: 加测试** — `tests/defaults.test.ts` 末尾追加：
  ```ts
  test("默认主题色为橘色", () => {
    assert.equal(sanitizeState({}).settings.accent, "orange");
  });
  test("已保存的橘色主题色被保留", () => {
    assert.equal(sanitizeState({ settings: { accent: "orange" } }).settings.accent, "orange");
  });
  ```
- [ ] **Step 7: 跑测试验证** — `npm run test:logic`，预期新增 2 条通过且无回归。

---

## Task B: 顶部「界面 bar」重构（App.tsx）

**Files:** Modify `src/App.tsx`

把三个视图相关动作上提到 App：`countdownSorting`、`todoCreateOpen`、`countdownCreateOpen`。header 右侧按端渲染：

- 桌面：`[桌面小组件] [倒数日排序(仅 countdowns 视图且有数据)] [ThemeToggle]`
- 手机：`[新建+(仅 todos / countdowns 视图)]`（不显示 ThemeToggle）

- [ ] **Step 1: 上提 state** — 在 `App` 组件内新增：
  ```ts
  const [countdownSorting, setCountdownSorting] = useState(false);
  const [todoCreateOpen, setTodoCreateOpen] = useState(false);
  const [countdownCreateOpen, setCountdownCreateOpen] = useState(false);
  const countdownCount = useAppStore((s) => s.countdowns.length);
  ```
- [ ] **Step 2: 切换视图时关闭排序/新建弹层** — 在已有的 `useEffect([view])` 里追加：
  ```ts
  setCountdownSorting(false);
  setTodoCreateOpen(false);
  setCountdownCreateOpen(false);
  ```
- [ ] **Step 3: 重写 header 右侧** — 把 `<header>` 内右侧 `<div className="flex shrink-0 items-center gap-2">` 替换为：
  ```tsx
  <div className="flex shrink-0 items-center gap-2">
    {desktop ? (
      <button /* 桌面小组件，保持原逻辑 */ />
    ) : null}

    {desktop && view === "countdowns" && countdownCount > 0 ? (
      <button
        type="button"
        onClick={() => setCountdownSorting((v) => !v)}
        className={cn(
          "flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
          countdownSorting
            ? "border-transparent bg-brand text-white"
            : "border-line bg-card text-muted hover:text-ink",
        )}
      >
        {countdownSorting ? "完成" : "排序"}
      </button>
    ) : null}

    {mobile && (view === "todos" || view === "countdowns") ? (
      <button
        type="button"
        aria-label={view === "todos" ? "新建任务" : "新建倒数日"}
        onClick={() =>
          view === "todos" ? setTodoCreateOpen(true) : setCountdownCreateOpen(true)
        }
        className="fd-primary grid h-9 w-9 place-items-center rounded-full shadow-md transition-transform active:scale-95"
      >
        <Plus size={18} />
      </button>
    ) : null}

    {desktop ? <ThemeToggle value={theme} onChange={setTheme} /> : null}
  </div>
  ```
  （`Plus` 需从 `lucide-react` 导入。）
- [ ] **Step 4: 下发 props** — `<CountdownView />` → `<CountdownView sorting={countdownSorting} onSortingChange={setCountdownSorting} createOpen={countdownCreateOpen} onCreateOpenChange={setCountdownCreateOpen} />`；`<TodoView />` → `<TodoView createOpen={todoCreateOpen} onCreateOpenChange={setTodoCreateOpen} />`。
- [ ] **Step 5: 手机视图切换动效（与 Task I 协同）** — 内容区外层包一层 keyed 动画容器：
  ```tsx
  <div ref={contentRef} className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-6">
    <div key={view} className={cn(mobile && "fd-view-in")}>
      {view === "pomodoro" && <PomodoroView />}
      ...
    </div>
  </div>
  ```
  （`fd-view-in` 在 Task I / index.css 定义。）

---

## Task C: CountdownView 接收 lifted 状态

**Files:** Modify `src/components/CountdownView.tsx`

- [ ] **Step 1: 组件签名接 props**
  ```ts
  interface CountdownViewProps {
    sorting: boolean;
    onSortingChange: (v: boolean) => void;
    createOpen: boolean;
    onCreateOpenChange: (v: boolean) => void;
  }
  export default function CountdownView({ sorting, onSortingChange, createOpen, onCreateOpenChange }: CountdownViewProps) {
  ```
- [ ] **Step 2: 删除组件内自管的 `sorting` 与 `createOpen` state**（原第 623–624 行的 `useState`），所有引用改用 props。`submit()` 里的 `setCreateOpen(false)` → `onCreateOpenChange(false)`。
- [ ] **Step 3: 移除手机端顶部「＋」按钮块**（原第 756–769 行 `mobile ? ... : newForm`），改为始终渲染 `newForm`？——不行，手机端不能显示内联表单（需求是加号进 bar，弹层新建）。改为：**始终不渲染内联 `newForm` 在主体**；弹层仍由 `createOpen` 控制。即把该三元整块删掉，主体直接进入提示文案与列表。弹层 JSX（原 880–911）保留，但条件由 `mobile && createOpen` 改为 `createOpen`（因为桌面端现在也通过…不，桌面端还是内联 newForm）。
  - 修正：桌面端仍需内联 `newForm`。所以：
    ```tsx
    {mobile ? null : newForm}
    ```
    即手机端不渲染内联表单（靠 bar 的＋弹层），桌面端保留内联。
- [ ] **Step 4: 移除主体内的「排序/完成」按钮（原 779–794）在桌面端的渲染**；手机端保留（手机排序仍在视图内）：
  ```tsx
  {mobile && items.length > 0 ? (
    <div className="flex items-center justify-end">
      <button onClick={() => onSortingChange(!sorting)} ...>{sorting ? "完成" : "排序"}</button>
    </div>
  ) : null}
  ```
  卡片上的 `<SortButtons>` 仍用 props 的 `sorting` 渲染。
- [ ] **Step 5: 弹层条件** — 原 `mobile && createOpen ? createPortal(...)` 中 `createOpen` 已是 prop；去掉 `mobile &&`（桌面端不会走到这里因为桌面用内联，且 App 只在 mobile 显示＋，但 prop 可能为 true？App 的＋只在 mobile 渲染，所以 createOpen 只在 mobile 为 true。保留 `createOpen &&` 即可，去掉 `mobile &&` 更干净）。

---

## Task D: TodoView 接收 createOpen + 展开图标常显

**Files:** Modify `src/components/TodoView.tsx`

- [ ] **Step 1: 组件签名接 props**
  ```ts
  interface TodoViewProps {
    createOpen: boolean;
    onCreateOpenChange: (v: boolean) => void;
  }
  export default function TodoView({ createOpen, onCreateOpenChange }: TodoViewProps) {
  ```
- [ ] **Step 2: 删除自管 `createOpen` state**（原第 129 行），`submit()` 中 `setCreateOpen(false)` → `onCreateOpenChange(false)`。
- [ ] **Step 3: 移除手机端顶部「＋」按钮块**（原 280–293 行 `mobile ? ... : newForm`），改为 `{mobile ? null : newForm}`（桌面保留内联，手机靠 bar ＋）。
- [ ] **Step 4: 弹层条件** — 原 `mobile && createOpen ? createPortal(...)` 去掉 `mobile &&`，仅 `createOpen &&`。
- [ ] **Step 5: 展开图标始终显示（双端）** — 原第 374–379 行 className 的 `totalSteps > 0 ? ... : "text-muted opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 hover:text-brand"` 改为：
  ```ts
  totalSteps > 0
    ? "text-muted hover:text-brand"
    : "text-muted hover:text-brand",
  ```
  即无步骤时的 `ListChecks` 图标不再 `opacity-0`，始终可见。

---

## Task E: store 增加 resetPresets 动作

**Files:**
- Modify: `src/store/useAppStore.ts`（Actions 接口 + 实现）
- Modify: `src/lib/timerPresets.ts`（导出工厂重置辅助，可选）
- Test: `tests/store.test.ts`（断言重置后预设恢复工厂值且当前时长同步）

- [ ] **Step 1: 声明 action** — `Actions` 接口 `applyPreset` 之后加：
  ```ts
  /** 把三个快速预设恢复为工厂默认值，并同步到当前时长。 */
  resetPresets: () => void;
  ```
- [ ] **Step 2: 实现** — 在 `applyPreset` 实现之后加：
  ```ts
  resetPresets: () => {
    const { settings, timer } = get();
    const activeId = activePresetId(settings);
    const next: Settings = {
      ...settings,
      presetValues: { ...defaultPresetValues },
      // 若当前命中某个预设，把工厂时长写回当前工作/休息长度；否则保持现状。
      ...(activeId ? defaultPresetValues[activeId] : {}),
    };
    const key = minutesKeyFor(timer.mode);
    const changed = activeId ? defaultPresetValues[activeId][key] !== settings[key] : false;
    const stopwatchFocus = timer.timing === "stopwatch" && timer.mode === "work";
    const nextTimer =
      changed && !timer.running && !stopwatchFocus
        ? { ...timer, remaining: durationFor(timer.mode, next), duration: durationFor(timer.mode, next) }
        : timer;
    set({ settings: next, timer: nextTimer });
  },
  ```
  需在文件顶部已导入 `defaultPresetValues`、`activePresetId`、`minutesKeyFor`、`durationFor`（检查现有导入，缺则补）。
- [ ] **Step 3: 加测试** — `tests/store.test.ts` 追加：
  ```ts
  test("resetPresets 恢复工厂预设并同步当前时长", () => {
    resetStore();
    useAppStore.getState().updateSettings({ workMin: 40 }); // 写回 classic 预设
    assert.equal(useAppStore.getState().settings.presetValues.classic.workMin, 40);
    useAppStore.getState().resetPresets();
    const { settings } = useAppStore.getState();
    assert.equal(settings.presetValues.classic.workMin, 25);
    assert.equal(settings.presetValues.deep.workMin, 50);
    assert.equal(settings.presetValues.sprint.workMin, 15);
    assert.equal(settings.workMin, 25); // classic 为当前预设，时长同步
  });
  ```
- [ ] **Step 4: 跑测试** — `npm run test:logic` 预期通过。

---

## Task F: SettingsView 布局与重置

**Files:** Modify `src/components/SettingsView.tsx`

- [ ] **Step 1: 取 store action** — 组件内 `const resetPresets = useAppStore((s) => s.resetPresets);`
- [ ] **Step 2: 快速预设按钮手机竖排右对齐 + 重置按钮** — 原「快速预设」Row 的 children：
  ```tsx
  <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:flex-wrap sm:justify-end">
    {TIMER_PRESETS.map(...)}  {/* 原按钮不变 */}
    <button
      type="button"
      onClick={() => resetPresets()}
      title="恢复三个预设为默认时长"
      aria-label="重置快速预设"
      className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:text-ink"
    >
      <RotateCcw size={11} /> 重置
    </button>
  </div>
  ```
  （`RotateCcw` 已在文件导入；手机端每个按钮各占一行且右对齐，桌面端同行。）
- [ ] **Step 3: 声音类型手机端 3 列无灰底** — 原「声音类型」Row 中：
  ```tsx
  {mobile ? (
    <div className="grid w-full grid-cols-3 gap-1.5 sm:w-auto">
      {NOISES.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => updateSettings({ noise: opt.value })}
          className={cn(
            "rounded-full px-2 py-1.5 text-xs font-medium transition-colors",
            settings.noise === opt.value
              ? "bg-card text-ink shadow-sm ring-1 ring-line"
              : "text-muted hover:text-ink",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  ) : (
    <Segmented options={NOISES} value={settings.noise} onChange={(v) => updateSettings({ noise: v })} />
  )}
  ```
  注意 Row 的右侧容器是 `flex flex-wrap items-center gap-2 sm:justify-end`；手机端 Row 整体是 `flex-col`（label 在上，控件在下），控件区用 `w-full` 让 3 列铺开，前 3 后 3 自然两行。桌面端保持原 Segmented。`cn` 已导入。
- [ ] **Step 4: 主题行用图标控件（含新系统图标）** — 原「主题」Row 中 `<Segmented options={THEMES} .../>` 替换为：
  ```tsx
  <ThemeToggle value={settings.theme} onChange={setTheme} labels />
  ```
  并在文件顶部从 `./ThemeToggle` 导入 `ThemeToggle`。（`THEMES` 常量若无其它引用可删除。）

---

## Task G: ThemeToggle 跟随系统图标换日月＋斜杠 + 可选 labels

**Files:** Modify `src/components/ThemeToggle.tsx`

- [ ] **Step 1: 新增 `SunMoonSlash` 内联图标组件**（置于文件顶部，lucide 同风格 24×24 stroke）：
  ```tsx
  function SunMoonSlash({ size = 15 }: { size?: number }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2v2" />
        <path d="M14.837 16.385a6 6 0 1 1-7.223-7.222c.624-.147.97.66.715 1.248a4 4 0 0 0 5.26 5.259c.589-.255 1.396.09 1.248.715" />
        <path d="M16 12a4 4 0 0 0-4-4" />
        <path d="m19 5-1.256 1.256" />
        <path d="M20 12h2" />
        <line x1="4" y1="4" x2="20" y2="20" />
      </svg>
    );
  }
  ```
  （前 5 条 path 取自 lucide `sun-moon`，最后加一条对角斜线。）
- [ ] **Step 2: OPTIONS 改图标 + 支持 labels**
  ```ts
  const OPTIONS: { value: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { value: "light", label: "浅色", Icon: Sun },
    { value: "dark", label: "深色", Icon: Moon },
    { value: "system", label: "跟随系统", Icon: SunMoonSlash },
  ];
  ```
  删除 `Monitor` 导入。
- [ ] **Step 3: 组件支持 `labels` prop**
  ```ts
  interface Props {
    value: ThemeMode;
    onChange: (mode: ThemeMode) => void;
    labels?: boolean;
  }
  export function ThemeToggle({ value, onChange, labels = false }: Props) {
    return (
      <div className="flex items-center gap-0.5 rounded-full border border-line bg-solid p-1">
        {OPTIONS.map(({ value: v, label, Icon }) => (
          <button
            key={v}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => onChange(v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200",
              value === v ? "bg-card text-brand shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            <Icon size={15} />
            {labels ? <span>{label}</span> : null}
          </button>
        ))}
      </div>
    );
  }
  ```

---

## Task H: 界面内 FocusDay 图标改为圆角方形

**Files:**
- Create: `src/components/BrandMark.tsx`
- Modify: `src/components/Sidebar.tsx`（用 BrandMark 替换 Timer 方块）

- [ ] **Step 1: 新建 `BrandMark.tsx`** — 内联 `app-icon.svg` 的图形（带圆角矩形底 + 时钟 + 番茄叶），默认 36px：
  ```tsx
  export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 1024 1024"
        className={className}
        aria-hidden="true"
      >
        {/* 复制 app-icon.svg 的 defs + 图形内容 */}
      </svg>
    );
  }
  ```
  SVG 自带 `rx="232"` 圆角矩形，即圆角方形；无需额外容器圆角。
- [ ] **Step 2: Sidebar 使用** — 原第 36–38 行：
  ```tsx
  <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white shadow-sm">
    <Timer size={18} />
  </div>
  ```
  替换为：
  ```tsx
  <BrandMark size={36} className="shadow-sm" />
  ```
  移除不再使用的 `Timer` 导入（若 Sidebar 其它地方仍用 Timer 则保留；检查 NAV 中番茄钟用的也是 Timer——NAV 仍需 `Timer`，所以保留导入，仅替换 logo 处）。
- [ ] **Step 3: 构建验证** — `npm run build` 通过。

---

## Task I: 手机端过渡动画

**Files:**
- Modify: `src/index.css`（新增 `fd-view-in` keyframe）
- Modify: `src/components/Sidebar.tsx`（`MobileNav` 激活图标加缩放过渡）

- [ ] **Step 1: CSS keyframe** — `index.css` 现有 `.fd-fade` 之后追加：
  ```css
  @keyframes fd-view-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  .fd-view-in {
    animation: fd-view-in 0.22s cubic-bezier(0.32, 0.72, 0, 1) both;
  }
  @media (prefers-reduced-motion: reduce) {
    .fd-view-in { animation: none; }
  }
  ```
- [ ] **Step 2: App 内容区应用** — 已在 Task B Step 5 用 `key={view}` + `mobile && "fd-view-in"` 包裹。
- [ ] **Step 3: 底部导航激活态微动效** — `MobileNav` 中图标 `<Icon size={19} className={active ? "text-brand" : "text-muted"} />` 改为：
  ```tsx
  <Icon
    size={19}
    className={cn(
      "transition-transform duration-200",
      active ? "scale-110 text-brand" : "text-muted",
    )}
  />
  ```

---

## Task J: 端到端验证

- [ ] **Step 1: 类型与构建** — `npm run build`（`tsc --noEmit && vite build`）通过。
- [ ] **Step 2: 逻辑测试** — `npm run test:logic` 全绿（含新增断言）。
- [ ] **Step 3: 双端截图核对** — 启动 `npm run preview`（或 dev），用 Playwright 脚本在 1280×800（桌面）与 390×844（手机）截图：
  - 桌面倒数日页：header 出现「排序」按钮，视图内无重复排序按钮；切换后卡片出现上下箭头。
  - 手机待办/倒数日页：header 右侧出现「＋」，视图内无内联表单、无顶部＋；点＋弹层正常。
  - 手机设置页：快速预设三按钮竖排右对齐 + 重置；声音类型 2 行×3 列无灰底圆角；主题行图标控件（跟随系统为日月+斜杠）；主题配色含橘色且默认选中。
  - 手机 header 不出现深浅色切换；设置页可切换。
  - 待办列表：无步骤任务的展开/拆分图标始终可见。
  - 视图切换有淡入上移动效；底部导航激活图标放大。
  - 侧栏 logo 为圆角方形 app 图标。
- [ ] **Step 4: 回归** — 切深浅色、切主题色（含橘色）、切预设、重置预设均正常；APK/桌面逻辑不受影响（仅前端 UI）。

---

## Self-Review

- **需求覆盖**：10 条需求逐条映射到 Task A–I，无遗漏。
- **占位符**：所有步骤给出具体代码与文件路径，无 TBD。
- **类型一致**：`resetPresets` 在接口与实现同名；`CountdownView`/`TodoView` props 名在 App 与组件间一致（`sorting/onSortingChange/createOpen/onCreateOpenChange`）。
- **风险**：Task B 上提 state 后，桌面端 `newForm` 仍在 CountdownView 内联渲染（`mobile ? null : newForm`），不影响桌面；手机端弹层由 App 的＋触发，`createOpen` prop 驱动。切视图时关闭弹层/排序，避免状态残留。

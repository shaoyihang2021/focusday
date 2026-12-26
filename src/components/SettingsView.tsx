import type { ReactNode } from "react";
import { useState } from "react";
import {
  Bell,
  Cake,
  Database,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Keyboard,
  LayoutGrid,
  Palette,
  Rocket,
  RotateCcw,
  Target,
  Upload,
  Waves,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useAppStore } from "../store/useAppStore";
import { accentForGiftTheme, widgetScale } from "../store/defaults";
import { hasReachedAdult } from "../lib/gift";
import { TIMER_PRESETS, activePresetId, presetHint } from "../lib/timerPresets";
import { cn } from "../lib/cn";
import { Card, ConfirmDialog, Segmented, Stepper, Toggle } from "./ui";
import { ColorSwatch } from "./ColorSwatch";
import { CustomColorPicker } from "./ColorPicker";
import { ThemeToggle } from "./ThemeToggle";
import ManualSection from "./ManualSection";
import {
  applyWidgetWindowSettings,
  setAutoLaunch,
  setGlobalShortcut,
} from "../lib/widget";
import { exportBackup, importBackup } from "../lib/backup";
import { pickWidgetBackground, pickAppBackground } from "../lib/widgetBackground";
import { audioFileName, pickLocalAudio } from "../lib/noiseFile";
import { openReleasePage } from "../lib/links";
import { isDesktopRuntime, isMobileOS, isTauri } from "../lib/env";
import { formatDate, todayISO } from "../lib/date";
import type { Accent, GiftTheme, NoiseType, WidgetSize, WidgetSkin } from "../types";

declare const __APP_VERSION__: string;

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="fd-pop p-5">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
        <span className="text-brand">{icon}</span>
        {title}
      </div>
      <div className="divide-y divide-line">{children}</div>
    </Card>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    // Label on the left, control on the right — on both desktop and phones.
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}

const SIZES: { value: WidgetSize; label: string }[] = [
  { value: "small", label: "小" },
  { value: "medium", label: "中" },
  { value: "large", label: "大" },
];

const ACCENT_SWATCH: { value: Accent; label: string; color: string }[] = [
  { value: "tomato", label: "番茄红", color: "#ff3b30" },
  { value: "orange", label: "刘橘", color: "#ff8a1f" },
  { value: "ocean", label: "海洋蓝", color: "#007aff" },
  { value: "violet", label: "紫罗兰", color: "#5856d6" },
  { value: "forest", label: "森林绿", color: "#34c759" },
];

/** 选中某些配色时，在说明文字里带上她的专属叫法。 */
const ACCENT_NICKNAME: Partial<Record<Accent, string>> = {
  orange: "刘橘",
  forest: "柳绿",
  violet: "流紫",
};

/** 礼物版主题风格。 */
const GIFT_THEMES: { value: GiftTheme; label: string }[] = [
  { value: "none", label: "无" },
  { value: "jade", label: "瑜白" },
  { value: "orange", label: "刘橘" },
  { value: "violet", label: "流紫" },
  { value: "forest", label: "柳绿" },
];

const GIFT_THEME_NICKNAME: Record<GiftTheme, string> = {
  none: "无",
  jade: "瑜白",
  orange: "刘橘",
  violet: "流紫",
  forest: "柳绿",
};

const SKINS: { value: WidgetSkin; label: string }[] = [
  { value: "glass", label: "玻璃" },
  { value: "solid", label: "纯色" },
  { value: "outline", label: "描边" },
  { value: "ghost", label: "幽灵" },
];

const NOISES: { value: NoiseType; label: string }[] = [
  { value: "off", label: "无" },
  { value: "light_rain", label: "小雨" },
  { value: "medium_rain", label: "中雨" },
  { value: "heavy_rain", label: "大雨" },
  { value: "campfire", label: "篝火" },
  { value: "forest", label: "森林" },
  { value: "classroom", label: "教室" },
  { value: "library", label: "图书馆" },
];

const HOTKEYS: { value: string; label: string }[] = [
  { value: "", label: "关闭快捷键" },
  { value: "CommandOrControl+Shift+F", label: "Ctrl + Shift + F" },
  { value: "CommandOrControl+Shift+Space", label: "Ctrl + Shift + 空格" },
  { value: "Alt+Shift+F", label: "Alt + Shift + F" },
  { value: "CommandOrControl+Alt+F", label: "Ctrl + Alt + F" },
];

export default function SettingsView({ onOpenGuide }: { onOpenGuide?: () => void }) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const applyPreset = useAppStore((s) => s.applyPreset);
  const setTheme = useAppStore((s) => s.setTheme);
  const hydrate = useAppStore((s) => s.hydrate);
  const resetAll = useAppStore((s) => s.resetAll);
  // 成年日之前锁住"回顾"，避免她提前看到生日引导。
  const guideUnlocked = hasReachedAdult();
  const resetPresets = useAppStore((s) => s.resetPresets);
  const widgetVisible = useAppStore((s) => s.widgetVisible);
  const setWidgetVisible = useAppStore((s) => s.setWidgetVisible);
  const tauri = isTauri();
  const desktop = isDesktopRuntime();
  const mobile = isMobileOS();

  const [status, setStatus] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<"import" | "reset" | null>(null);

  const applyWidgetPrefs = (next: { alwaysOnTop?: boolean; size?: WidgetSize }) => {
    void applyWidgetWindowSettings({
      alwaysOnTop: next.alwaysOnTop ?? settings.widgetAlwaysOnTop,
      scale: widgetScale[next.size ?? settings.widgetSize],
    });
  };

  const handleHotkey = (accelerator: string) => {
    updateSettings({ hotkey: accelerator });
    if (!tauri) return;
    void setGlobalShortcut(accelerator).then((active) => {
      if (accelerator && !active) {
        updateSettings({ hotkey: "" });
        setStatus("快捷键注册失败，可能已被其他程序占用");
      } else if (accelerator) {
        setStatus("全局快捷键已生效，可在任意界面唤起主窗口");
      } else {
        setStatus("已关闭全局快捷键");
      }
    });
  };

  const handleOpenFocusSettings = async () => {
    if (!tauri) {
      setStatus("系统专注助手设置入口仅在桌面版可用");
      return;
    }
    try {
      await invoke("open_system_focus_settings");
      setStatus("已打开系统「专注助手」设置，可按需手动开启免打扰");
    } catch (err) {
      setStatus(`打开失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExport = async () => {
    try {
      const { todos, tags, countdowns, settings: s, timer, focusByDay } = useAppStore.getState();
      const path = await exportBackup({ todos, tags, countdowns, settings: s, timer, focusByDay });
      setStatus(path ? `备份已导出到 ${path}` : "已取消导出");
    } catch (err) {
      setStatus(`导出失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleImport = async () => {
    setPendingConfirm(null);
    try {
      const next = await importBackup();
      if (!next) {
        setStatus("已取消导入");
        return;
      }
      hydrate(next);
      setStatus("备份导入成功");
    } catch (err) {
      setStatus(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handlePickBackground = async () => {
    try {
      const background = await pickWidgetBackground();
      if (!background) return;
      updateSettings({ widgetBackground: background });
      setStatus("小组件背景图片已更新");
    } catch (err) {
      setStatus(`设置背景图片失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handlePickAppBackground = async () => {
    try {
      const background = await pickAppBackground();
      if (!background) return;
      updateSettings({ appBackground: background });
      setStatus("主界面背景已更新");
    } catch (err) {
      setStatus(`设置背景图片失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handlePickNoise = async () => {
    try {
      const path = await pickLocalAudio();
      if (!path) return;
      updateSettings({ noise: "custom", customNoise: path });
      setStatus("已添加本地背景音频，计时开始时循环播放");
    } catch (err) {
      setStatus(`读取音频失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const clearCustomNoise = () => {
    updateSettings({ noise: "off", customNoise: null });
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <Section icon={<Palette size={16} />} title="外观">
        <Row label="主题" hint="浅色 / 深色 / 跟随系统">
          <ThemeToggle value={settings.theme} onChange={setTheme} labels />
        </Row>
        <Row
          label="主题风格"
          hint={`主界面的材质与底色；未选择时使用瑜白（${GIFT_THEME_NICKNAME[settings.themeStyle]}）`}
        >
          <Segmented
            options={GIFT_THEMES}
            value={settings.themeStyle}
            onChange={(themeStyle) => {
              const accent = accentForGiftTheme(themeStyle);
              updateSettings(accent ? { themeStyle, accent } : { themeStyle });
            }}
          />
        </Row>
        <Row
          label="主题配色"
          hint={`统一改变按钮、进度环与选中态的强调色${ACCENT_NICKNAME[settings.accent] ? `（${ACCENT_NICKNAME[settings.accent]}）` : ""}；彩虹圆点可无极自选`}
        >
          <div className="flex items-center gap-1.5">
            {ACCENT_SWATCH.map((accent) => (
              <ColorSwatch
                key={accent.value}
                color={accent.color}
                selected={settings.accent === accent.value}
                label={accent.label}
                size="md"
                onClick={() => updateSettings({ accent: accent.value })}
              />
            ))}
            <CustomColorPicker
              value={settings.customAccent ?? "#ff8a1f"}
              selected={settings.accent === "custom"}
              size="md"
              label="自定义强调色"
              onChange={(hex) => updateSettings({ accent: "custom", customAccent: hex })}
            />
          </div>
        </Row>
        <Row
          label="自定义背景"
          hint={
            settings.appBackground
              ? "图片仅保存在本地；点“恢复默认”回到柳榆壁纸"
              : "选一张自己的照片作为主界面背景"
          }
        >
          <div className="flex shrink-0 items-center gap-2">
            {settings.appBackground ? (
              <img
                src={settings.appBackground}
                alt=""
                className="h-8 w-12 rounded-md border border-line object-cover"
              />
            ) : null}
            <button
              type="button"
              onClick={() => void handlePickAppBackground()}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-solid"
            >
              <ImagePlus size={14} /> 选择图片
            </button>
            {settings.appBackground ? (
              <button
                type="button"
                onClick={() => updateSettings({ appBackground: null })}
                className="rounded-xl border border-line bg-card px-3 py-2 text-xs font-semibold text-muted transition-colors hover:text-ink"
              >
                恢复默认
              </button>
            ) : null}
          </div>
        </Row>
        <Toggle
          checked={settings.enableBirthdayBadge}
          onChange={(v) => updateSettings({ enableBirthdayBadge: v })}
          label="生日标识"
          hint="启用后，会在 2027 年 4 月 21 日当天打开生日引导"
        />
        <Row
          label="重新打开引导"
          hint={guideUnlocked ? "随时回顾这份生日礼物" : "2027 年 4 月 21 日之前无法查看，防止提前剧透"}
        >
          <button
            type="button"
            onClick={() => {
              updateSettings({ enableBirthdayBadge: true });
              onOpenGuide?.();
            }}
            disabled={!settings.enableBirthdayBadge || !guideUnlocked}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-solid disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Cake size={14} /> {guideUnlocked ? "立即查看" : "尚未解锁"}
          </button>
        </Row>
      </Section>

      <Section icon={<LayoutGrid size={16} />} title="时长预设">
        <Row label="快速预设" hint="套用预设记住的时长；改数字会存回当前选中的预设">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {TIMER_PRESETS.map((preset) => {
              const active = activePresetId(settings) === preset.id;
              const values = settings.presetValues[preset.id];
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={
                    "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors " +
                    (active
                      ? "border-brand/40 bg-brand-soft text-brand"
                      : "border-line bg-card text-muted hover:text-ink")
                  }
                >
                  {preset.label} {presetHint(values)}
                </button>
              );
            })}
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
        </Row>
        <Row label="专注" hint="专注阶段的默认时长">
          <Stepper
            value={settings.workMin}
            min={1}
            max={90}
            suffix="分钟"
            onChange={(v) => updateSettings({ workMin: v })}
          />
        </Row>
        <Row label="休息 · 短休息" hint="休息阶段的两个预设之一">
          <Stepper
            value={settings.shortMin}
            min={1}
            max={30}
            suffix="分钟"
            onChange={(v) => updateSettings({ shortMin: v })}
          />
        </Row>
        <Row label="休息 · 长休息">
          <Stepper
            value={settings.longMin}
            min={5}
            max={60}
            suffix="分钟"
            onChange={(v) => updateSettings({ longMin: v })}
          />
        </Row>
        <Row label="长休息间隔" hint="每完成 N 个番茄进入长休息">
          <Stepper
            value={settings.longEvery}
            min={2}
            max={8}
            suffix="个"
            onChange={(v) => updateSettings({ longEvery: v })}
          />
        </Row>
      </Section>

      <Section icon={<Target size={16} />} title="专注目标">
        <Row label="每日目标" hint="达到后今日进度会变为完成；设为 0 关闭">
          <Stepper
            value={settings.dailyGoalMin}
            min={0}
            max={720}
            step={15}
            suffix="分钟"
            onChange={(v) => updateSettings({ dailyGoalMin: v })}
          />
        </Row>
        <Row label="每周目标" hint="从周一累计到今天，设为 0 关闭">
          <Stepper
            value={settings.weeklyGoalMin}
            min={0}
            max={5040}
            step={30}
            suffix="分钟"
            onChange={(v) => updateSettings({ weeklyGoalMin: v })}
          />
        </Row>
      </Section>

      <Section icon={<Bell size={16} />} title="提醒与行为">
        <Toggle
          checked={settings.autoStart}
          onChange={(v) => updateSettings({ autoStart: v })}
          label="自动开始下一段"
          hint="结束后自动开始休息或下一轮专注"
        />
        <Toggle
          checked={settings.sound}
          onChange={(v) => updateSettings({ sound: v })}
          label="结束提示音"
          hint="每段结束时播放提示音"
        />
        <Toggle
          checked={settings.notify}
          onChange={(v) => updateSettings({ notify: v })}
          label="系统通知"
          hint="结束提醒会以系统通知推送"
        />
        <Toggle
          checked={settings.focusDnd}
          onChange={(v) => updateSettings({ focusDnd: v })}
          label="专注时免打扰"
          hint="专注进行中静默 FocusDay 自身的提示音与系统通知，主界面会显示「免打扰中」"
        />
        {desktop ? (
          <Row
            label="系统专注助手（勿扰）"
            hint="Windows 未向第三方程序开放切换系统级免打扰的接口，因此这里只提供设置入口，需由你手动开启"
          >
            <button
              type="button"
              onClick={() => void handleOpenFocusSettings()}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-solid"
            >
              <ExternalLink size={14} /> 打开系统设置
            </button>
          </Row>
        ) : null}
        {desktop ? (
          <Toggle
            checked={settings.trayCountdown}
            onChange={(v) => updateSettings({ trayCountdown: v })}
            label="托盘显示倒计时"
            hint="鼠标悬停托盘图标即可看到剩余时间与今日番茄数"
          />
        ) : null}
      </Section>

      <Section icon={<Waves size={16} />} title="背景音">
        <div className="py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            声音类型
          </p>
          <p className="mt-1 text-xs text-muted">
            计时开始时自动播放；内置音效均为实时合成，非实录
          </p>
          <div className="mt-2 rounded-2xl border border-line bg-solid p-1">
            <div className="grid grid-cols-3 gap-1">
              {NOISES.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateSettings({ noise: opt.value })}
                  className={cn(
                    "rounded-full px-2 py-1.5 text-xs font-medium transition-colors",
                    settings.noise === opt.value
                      ? "bg-card text-brand shadow-sm"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {opt.label}
                </button>
              ))}
              {settings.customNoise ? (
                <button
                  type="button"
                  onClick={() => updateSettings({ noise: "custom" })}
                  className={cn(
                    "rounded-full px-2 py-1.5 text-xs font-medium transition-colors",
                    settings.noise === "custom"
                      ? "bg-card text-brand shadow-sm"
                      : "text-muted hover:text-ink",
                  )}
                >
                  自定义
                </button>
              ) : null}
            </div>
          </div>
        </div>
        <Row
          label="本地音频"
          hint={settings.customNoise ? "计时开始时循环播放所选文件" : "选择设备上的音频文件作为背景音"}
        >
          {settings.customNoise ? (
            <div className="flex max-w-[16rem] items-center gap-2">
              <span className="truncate text-xs text-ink">
                {audioFileName(settings.customNoise)}
              </span>
              <button
                type="button"
                onClick={() => void handlePickNoise()}
                className="rounded-lg border border-line bg-card px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:text-ink"
              >
                更换
              </button>
              <button
                type="button"
                onClick={clearCustomNoise}
                className="rounded-lg border border-line bg-card px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:text-ink"
              >
                移除
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handlePickNoise()}
              className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              ＋ 从本地添加
            </button>
          )}
        </Row>
        <Row label="音量" hint={`当前 ${Math.round(settings.noiseVolume * 100)}%`}>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(settings.noiseVolume * 100)}
            onChange={(e) => updateSettings({ noiseVolume: Number(e.target.value) / 100 })}
            className="w-28 sm:w-40"
          />
        </Row>
        <Row label="音色亮度" hint={settings.noiseTone < 0.3 ? "低沉、闷" : settings.noiseTone > 0.8 ? "明亮、通透" : "均衡"}>
          <input
            type="range"
            min={0}
            max={100}
            step={2}
            value={Math.round(settings.noiseTone * 100)}
            onChange={(e) => updateSettings({ noiseTone: Number(e.target.value) / 100 })}
            className="w-28 sm:w-40"
          />
        </Row>
        <Row label="低频厚度" hint={`低架增益 ${settings.noiseBass > 0 ? "+" : ""}${settings.noiseBass} dB`}>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={settings.noiseBass}
            onChange={(e) => updateSettings({ noiseBass: Number(e.target.value) })}
            className="w-28 sm:w-40"
          />
        </Row>
      </Section>

      {desktop ? (
        <Section icon={<Keyboard size={16} />} title="全局快捷键">
        <Row
          label="唤起主窗口"
          hint={tauri ? "在任意程序中显示 / 隐藏主窗口" : "仅在桌面客户端中可用"}
        >
          <select
            value={settings.hotkey}
            onChange={(e) => handleHotkey(e.target.value)}
            disabled={!tauri}
            className="rounded-xl border border-line bg-solid px-3 py-2 text-sm text-ink outline-none focus:border-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            {HOTKEYS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Row>
      </Section>
      ) : null}

      {desktop ? (
        <Section icon={<Rocket size={16} />} title="启动与后台">
        <Toggle
          checked={settings.autoLaunch}
          onChange={(v) => {
            updateSettings({ autoLaunch: v });
            // Outside the desktop shell there is nothing to apply.
            if (!tauri) return;
            void setAutoLaunch(v).then((actual) => {
              if (actual !== v) {
                updateSettings({ autoLaunch: actual });
                setStatus("系统未接受开机自启设置");
              }
            });
          }}
          label="开机自动启动"
          hint={tauri ? "随 Windows 登录自动在后台启动" : "仅在桌面客户端中可用"}
        />
        <Toggle
          checked={settings.closeToTray}
          onChange={(v) => updateSettings({ closeToTray: v })}
          label="关闭窗口时最小化到托盘"
          hint="关闭主窗口后应用继续在系统托盘运行，可从托盘菜单退出"
        />
      </Section>
      ) : null}

      {desktop ? (
        <Section icon={<Eye size={16} />} title="桌面小组件">
        <Toggle
          checked={widgetVisible}
          onChange={setWidgetVisible}
          disabled={!tauri}
          label="显示桌面小组件"
          hint={
            tauri
              ? "与顶栏按钮、托盘菜单同步；关闭后小组件会隐藏到后台"
              : "仅在桌面客户端中可用"
          }
        />
        <Toggle
          checked={settings.widgetAlwaysOnTop}
          onChange={(v) => {
            updateSettings({ widgetAlwaysOnTop: v });
            applyWidgetPrefs({ alwaysOnTop: v });
          }}
          label="小组件窗口置顶"
          hint="开启后小组件会始终显示在其他窗口之上"
        />
        <Row label="小组件尺寸" hint="改变小组件浮窗的大小">
          <Segmented
            options={SIZES}
            value={settings.widgetSize}
            onChange={(size) => {
              updateSettings({ widgetSize: size });
              applyWidgetPrefs({ size });
            }}
          />
        </Row>
        <Row label="小组件皮肤" hint="选择小组件的外观风格">
          <Segmented
            options={SKINS}
            value={settings.widgetSkin}
            onChange={(skin) => updateSettings({ widgetSkin: skin })}
          />
        </Row>
        <div className="py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">自定义背景图片</p>
              <p className="mt-0.5 text-xs text-muted">
                {settings.widgetBackground
                  ? "图片仅保存在本地，并会随备份一起导出"
                  : "选一张照片作为小组件背景，文字会自动转为浅色"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {settings.widgetBackground ? (
                <>
                  <img
                    src={settings.widgetBackground}
                    alt="小组件背景预览"
                    className="h-10 w-14 rounded-lg border border-line object-cover"
                  />
                  <button
                    type="button"
                    disabled={!tauri}
                    onClick={() => void handlePickBackground()}
                    className="rounded-xl border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-solid disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    更换
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ widgetBackground: null })}
                    className="rounded-xl border border-line bg-card px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-solid hover:text-ink"
                  >
                    移除
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!tauri}
                  onClick={() => void handlePickBackground()}
                  className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-solid disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale"
                >
                  <ImagePlus size={14} /> 选择图片
                </button>
              )}
            </div>
          </div>
          {settings.widgetBackground ? (
            <div className="mt-3 flex items-center justify-between gap-4 border-t border-line pt-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">背景遮罩</p>
                <p className="mt-0.5 text-xs text-muted">
                  压暗图片以保证文字清晰，当前 {Math.round(settings.widgetBackgroundDim * 100)}%
                </p>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={2}
                value={Math.round(settings.widgetBackgroundDim * 100)}
                onChange={(e) => updateSettings({ widgetBackgroundDim: Number(e.target.value) / 100 })}
                className="w-28 sm:w-40"
              />
            </div>
          ) : null}
        </div>
        <div className="py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            显示内容
          </p>
          <p className="mt-1 text-xs text-muted">选择小组件上要显示的信息</p>
          <div className="mt-1.5 divide-y divide-line">
            <Toggle
              checked={settings.widgetShow.ring}
              onChange={(v) => updateSettings({ widgetShow: { ...settings.widgetShow, ring: v } })}
              label="环形进度"
              hint="关闭后以大字显示剩余时间"
            />
            <Toggle
              checked={settings.widgetShow.today}
              onChange={(v) => updateSettings({ widgetShow: { ...settings.widgetShow, today: v } })}
              label="今日番茄数"
            />
            <Toggle
              checked={settings.widgetShow.countdown}
              onChange={(v) =>
                updateSettings({ widgetShow: { ...settings.widgetShow, countdown: v } })
              }
              label="倒数日"
              hint="显示置顶或最近的一个倒数事件"
            />
            <Toggle
              checked={settings.widgetShow.todo}
              onChange={(v) => updateSettings({ widgetShow: { ...settings.widgetShow, todo: v } })}
              label="下一条待办"
            />
          </div>
        </div>
        <Toggle
          checked={settings.widgetLocked}
          onChange={(v) => updateSettings({ widgetLocked: v })}
          label="锁定小组件位置"
          hint="锁定后无法拖动小组件，避免误触；位置会被记住并在下次启动时还原"
        />
        <Row
          label="桌面小组件不透明度"
          hint={`只影响面板与背景图，文字始终清晰 · 当前 ${Math.round(settings.widgetOpacity * 100)}%`}
        >
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.widgetOpacity * 100)}
            onChange={(e) => updateSettings({ widgetOpacity: Number(e.target.value) / 100 })}
            className="w-28 sm:w-40"
          />
        </Row>
        <Row
          label="倒数日小组件不透明度"
          hint={`单独控制钉在桌面的倒数日小部件 · 当前 ${Math.round(settings.countdownWidgetOpacity * 100)}%`}
        >
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.countdownWidgetOpacity * 100)}
            onChange={(e) =>
              updateSettings({ countdownWidgetOpacity: Number(e.target.value) / 100 })
            }
            className="w-28 sm:w-40"
          />
        </Row>
      </Section>
      ) : null}

      <Section icon={<Database size={16} />} title="数据">
        {mobile ? null : (
          <>
            <Row label="导出备份" hint="把所有数据保存为 JSON 文件">
              <button
                type="button"
                disabled={!tauri}
                onClick={() => void handleExport()}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-solid disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download size={14} /> 导出
              </button>
            </Row>
            <Row label="导入备份" hint="从 JSON 文件恢复数据，会覆盖当前数据">
              <button
                type="button"
                disabled={!tauri}
                onClick={() => setPendingConfirm("import")}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-solid disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Upload size={14} /> 导入
              </button>
            </Row>
          </>
        )}
        <Row label="重置全部数据" hint="清空待办、倒数日、设置与专注统计，操作不可撤销">
          <button
            type="button"
            onClick={() => setPendingConfirm("reset")}
            className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-500/20"
          >
            <RotateCcw size={14} /> 重置
          </button>
        </Row>
      </Section>

      <Section icon={<Download size={16} />} title="更新">
        <Row label="检查更新" hint="打开的是原版 FocusDay 的发布页；礼物版不随原版更新">
          <button
            type="button"
            onClick={() => void openReleasePage()}
            title="打开 GitHub Releases"
            aria-label="打开 GitHub Releases"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-card text-ink transition-colors hover:bg-solid"
          >
            <ExternalLink size={15} />
          </button>
        </Row>
        <Row label="版本" hint="安装包会发布在 Releases 页面">
          <span className="text-xs font-semibold tabular-nums text-muted">v{__APP_VERSION__}</span>
        </Row>
      </Section>

      <ManualSection />

      {status ? (
        <p className="fd-pop rounded-xl border border-line bg-card px-4 py-2.5 text-xs break-all text-muted">
          {status}
        </p>
      ) : null}

      <p className="text-center text-[11px] text-muted">
        FocusDay v{__APP_VERSION__} · 番茄工作法 + 待办清单 + 倒数日 · {formatDate(todayISO())}
      </p>

      <ConfirmDialog
        open={pendingConfirm === "import"}
        title="导入备份会覆盖当前全部数据"
        description="现有待办、倒数日、设置与统计都会被备份文件替换，此操作不可撤销。"
        confirmText="选择文件"
        tone="danger"
        onConfirm={() => void handleImport()}
        onCancel={() => setPendingConfirm(null)}
      />
      <ConfirmDialog
        open={pendingConfirm === "reset"}
        title="确定要清空全部数据吗？"
        description="待办、倒数日、设置与专注统计都会被清除，此操作不可恢复。"
        confirmText="清空全部数据"
        tone="danger"
        onConfirm={() => {
          setPendingConfirm(null);
          resetAll();
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}

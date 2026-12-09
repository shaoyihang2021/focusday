import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Cake, PartyPopper, Sparkles, Target, Calendar, CheckCircle2, X } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { cn } from "../lib/cn";

const FEATURES = [
  { icon: Target, title: "专注番茄钟", desc: "25 分钟高质量专注，让每一刻都有分量" },
  { icon: Calendar, title: "倒数日管理", desc: "记下生日、纪念日和每一个值得期待的日子" },
  { icon: CheckCircle2, title: "待办 & 统计", desc: "拆解大目标，看到专注的积累和成长" },
];

export function BirthdayGuide() {
  const open = useAppStore((s) => s.settings.enableBirthdayBadge && !s.settings.birthdayGuideSeen);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const dismiss = () => updateSettings({ birthdayGuideSeen: true });

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fd-fade fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="fd-pop relative w-full max-w-md overflow-hidden rounded-3xl border border-line bg-card shadow-2xl">
        <div className="relative overflow-hidden bg-gradient-to-br from-pink-100 via-rose-50 to-amber-100 px-6 pt-8 pb-6 dark:from-pink-900/30 dark:via-rose-900/20 dark:to-amber-900/30">
          <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-gradient-to-br from-pink-400/30 to-amber-300/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-8 -left-8 h-32 w-32 rounded-full bg-gradient-to-tr from-violet-400/25 to-pink-300/20 blur-2xl" />

          <button
            ref={closeBtnRef}
            type="button"
            onClick={dismiss}
            aria-label="关闭引导"
            className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full border border-line/60 bg-card/80 text-muted transition-colors hover:text-ink"
          >
            <X size={16} />
          </button>

          <div className="relative flex flex-col items-center gap-3 text-center">
            <div className="relative">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/80 text-brand shadow-lg ring-1 ring-white/60 backdrop-blur-sm dark:bg-white/10 dark:ring-white/10">
                <Cake size={30} />
              </div>
              <PartyPopper
                size={18}
                className="absolute -top-1 -right-1 text-amber-500 dark:text-amber-400"
              />
              <Sparkles
                size={14}
                className="absolute -bottom-1 -left-1 text-pink-500 dark:text-pink-400"
              />
            </div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              欢迎来到 FocusDay
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              让专注变得像庆祝一样轻松 —
              <br />
              每完成一个番茄，都是送给自己的小礼物 🎂
            </p>
          </div>
        </div>

        <div className="space-y-3 px-6 py-5">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="flex items-start gap-3 rounded-xl border border-line bg-card/60 px-3 py-2.5 transition-colors hover:bg-solid/60"
            >
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                <feature.icon size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{feature.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{feature.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
          <button
            type="button"
            onClick={dismiss}
            className={cn(
              "flex h-9 min-w-[120px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-all",
              "fd-primary shadow-sm hover:brightness-105 active:scale-[0.98]",
            )}
          >
            开始专注
            <Cake size={14} />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

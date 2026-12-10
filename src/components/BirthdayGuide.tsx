import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PartyPopper, Sparkles, Target, Calendar, CheckCircle2, X, ArrowRight } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { cn } from "../lib/cn";
import { FishSymbol } from "./FishSymbol";
import { GIFT_NAME, BIRTH_MONTH, BIRTH_DAY, hasReachedAdult } from "../lib/gift";

/** 引导内容版本：改过引导就 +1，老用户升级后会再看一次新版。 */
export const GUIDE_VERSION = 3;

const FEATURES = [
  { icon: Target, title: "专注番茄钟", desc: "25 分钟高质量专注，让每一刻都有分量" },
  {
    icon: Calendar,
    title: "倒数日管理",
    desc: `已为你记下每年 ${BIRTH_MONTH} 月 ${BIRTH_DAY} 日的生日，记得回来看倒数`,
  },
  { icon: CheckCircle2, title: "待办 & 统计", desc: "拆解大目标，看到专注的积累和成长" },
];

/** 对数人生曲线：横轴 4–80 岁，纵轴是"感觉上的人生进度"。 */
const LOG_CURVE = (() => {
  const max = Math.log(80 / 4);
  const points: string[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const age = 4 + (76 * i) / 40;
    const x = 14 + ((age - 4) / 76) * 214;
    const y = 96 - (Math.log(age / 4) / max) * 76;
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
})();

export function BirthdayGuide() {
  const open = useAppStore(
    (s) => s.settings.enableBirthdayBadge && s.settings.birthdayGuideVersion < GUIDE_VERSION,
  );
  const updateSettings = useAppStore((s) => s.updateSettings);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState(0);

  // 只有还没到成年日时才提"即将成年"，过了这天就只送生日祝福。
  const turningAdult = !hasReachedAdult();

  const dismiss = () => updateSettings({ birthdayGuideVersion: GUIDE_VERSION });

  useEffect(() => {
    if (!open) return;
    setPage(0);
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
        <div className="relative overflow-hidden bg-gradient-to-br from-amber-100 via-orange-50 to-rose-50 px-6 pt-8 pb-6 dark:from-orange-900/30 dark:via-amber-900/20 dark:to-rose-900/20">
          <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-gradient-to-br from-orange-400/30 to-amber-300/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-8 -left-8 h-32 w-32 rounded-full bg-gradient-to-tr from-rose-400/25 to-orange-300/20 blur-2xl" />

          {/* 关闭：整块灰色圆圈都是点击区（外扩 6px 的隐形热区） */}
          <button
            ref={closeBtnRef}
            type="button"
            onClick={dismiss}
            aria-label="关闭引导"
            className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full border border-line/60 bg-card/80 text-muted transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:text-ink"
          >
            <X size={17} />
          </button>

          <div className="relative flex flex-col items-center gap-3 text-center">
            {page === 0 ? (
              <div className="relative">
                <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/80 text-brand shadow-lg ring-1 ring-white/60 backdrop-blur-sm dark:bg-white/10 dark:ring-white/10">
                  <FishSymbol size={36} />
                </div>
                <PartyPopper
                  size={18}
                  className="absolute -top-1 -right-1 text-amber-500 dark:text-amber-400"
                />
                <Sparkles
                  size={14}
                  className="absolute -bottom-1 -left-1 text-orange-500 dark:text-orange-400"
                />
              </div>
            ) : null}

            {page === 0 ? (
              <>
                <h2 className="text-xl font-bold tracking-tight text-ink">生日快乐，{GIFT_NAME}</h2>
                <p className="text-sm leading-relaxed text-muted">
                  {turningAdult ? "恭喜你即将翻开成年的篇章" : "又长大一岁啦"}
                  <br />
                  愿你像小鱼一样自在，每一岁都游向喜欢的方向 🎂
                </p>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold tracking-tight text-ink">十八岁，生命的中点</h2>
                <p className="text-sm leading-relaxed text-muted">
                  假设记忆从 4 岁开始，80 岁为止，
                  <br />
                  在你的对数感觉里，生命的中点其实是 18 岁。
                </p>
              </>
            )}
          </div>
        </div>

        <div className="space-y-3 px-6 py-5">
          {page === 0 ? (
            <>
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

              <div className="rounded-xl border border-brand/30 bg-brand-soft/60 px-3.5 py-3 text-center">
                {turningAdult ? (
                  <>
                    <p className="text-sm font-semibold text-ink">
                      十八岁，是新的开始，也是礼物本身。
                    </p>
                    <p className="mt-0.5 text-xs text-muted">愿成年的你，依然保有热爱与好奇。</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-ink">愿你有热爱，也有被爱。</p>
                    <p className="mt-0.5 text-xs text-muted">每一年，都值得被认真期待。</p>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-line bg-card/60 px-4 pt-3 pb-2">
                <svg viewBox="0 0 240 108" className="h-28 w-full" role="img" aria-label="对数人生曲线">
                  {/* 坐标轴 */}
                  <line x1="14" y1="96" x2="228" y2="96" className="stroke-line" strokeWidth="1" />
                  <line x1="14" y1="14" x2="14" y2="96" className="stroke-line" strokeWidth="1" />
                  {/* 50% 参考线 */}
                  <line
                    x1="14"
                    y1="58"
                    x2="228"
                    y2="58"
                    className="stroke-line"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  {/* 对数曲线 */}
                  <path d={LOG_CURVE} fill="none" className="stroke-brand" strokeWidth="2" strokeLinecap="round" />
                  {/* 18 岁的中点 */}
                  <circle cx="53" cy="58" r="3.2" className="fill-brand" />
                  <text x="61" y="54" className="fill-brand" fontSize="8" fontWeight="600">
                    18 岁 · 感觉上的一半
                  </text>
                  {/* 轴标签 */}
                  <text x="14" y="106" fontSize="8" className="fill-muted" textAnchor="middle">
                    4 岁
                  </text>
                  <text x="228" y="106" fontSize="8" className="fill-muted" textAnchor="middle">
                    80 岁
                  </text>
                  <text x="12" y="10" fontSize="7.5" className="fill-muted" textAnchor="end">
                    感觉
                  </text>
                </svg>
                <p className="mt-1 text-center text-[11px] leading-relaxed text-muted">
                  横轴是年龄，纵轴是你感觉到的生命进度 · 越往后，一年过得越快
                </p>
              </div>
              <p className="px-1 text-center text-xs leading-relaxed text-muted">
                愿你带着已经走过的所有热爱，继续游向喜欢的远方。
              </p>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line px-6 py-4">
          <div className="flex items-center gap-1.5">
            {[0, 1].map((index) => (
              <button
                key={index}
                type="button"
                aria-label={`第 ${index + 1} 页`}
                onClick={() => setPage(index)}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  page === index ? "w-4 bg-brand" : "w-1.5 bg-line hover:bg-muted",
                )}
              />
            ))}
          </div>
          {page === 0 ? (
            <button
              type="button"
              onClick={() => setPage(1)}
              className="flex h-9 min-w-[120px] items-center justify-center gap-2 rounded-full border border-line bg-card px-5 text-sm font-semibold text-ink transition-colors hover:bg-solid"
            >
              下一页
              <ArrowRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              onClick={dismiss}
              className={cn(
                "flex h-9 min-w-[120px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-all",
                "fd-primary shadow-sm hover:brightness-105 active:scale-[0.98]",
              )}
            >
              收下祝福
              <FishSymbol size={14} color="#ffffff" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { cn } from "../lib/cn";

/**
 * 生日主题里的大蛋糕。
 *
 * 底部对齐顶栏下沿，上半部分故意长过顶栏，看起来像"立在标题栏上"。
 * 纯 SVG，跟随尺寸缩放，不挡任何点击。
 */
export function BirthdayCake({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none relative h-16 w-14 shrink-0 select-none self-end md:h-[104px] md:w-24",
        className,
      )}
    >
      <svg
        viewBox="0 0 120 150"
        className="h-full w-auto drop-shadow-[0_10px_16px_rgba(190,112,44,0.3)]"
      >
        <defs>
          <radialGradient id="fd-cake-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="fd-cake-bottom" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd7a4" />
            <stop offset="1" stopColor="#f9b878" />
          </linearGradient>
          <linearGradient id="fd-cake-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe9cb" />
            <stop offset="1" stopColor="#ffcf9b" />
          </linearGradient>
        </defs>

        {/* 烛光晕开的暖光 */}
        <ellipse cx="60" cy="40" rx="52" ry="46" fill="url(#fd-cake-glow)" />

        {/* 盘子 */}
        <ellipse cx="60" cy="137" rx="48" ry="9" fill="#e9c39a" opacity="0.55" />
        <ellipse cx="60" cy="134" rx="44" ry="7.5" fill="#fff4e6" />
        <ellipse cx="60" cy="132" rx="38" ry="5.5" fill="#fbdcc0" />

        {/* 下层蛋糕体 */}
        <rect x="16" y="90" width="88" height="40" rx="13" fill="url(#fd-cake-bottom)" />
        {/* 下层奶油 */}
        <path
          d="M16 104c6 0 6 9 12 9s6-9 12-9 6 11 12 11 6-11 12-11 6 9 12 9 6-9 12-9v14c0 6-5 11-11 11H27c-6 0-11-5-11-11z"
          fill="#fffaf1"
        />

        {/* 上层蛋糕体 */}
        <rect x="32" y="58" width="56" height="36" rx="12" fill="url(#fd-cake-top)" />
        {/* 上层奶油 */}
        <path
          d="M32 70c5 0 5 8 10 8s5-8 10-8 5 10 10 10 5-10 10-10 5 8 10 8v10c0 5-4 9-9 9H41c-5 0-9-4-9-9z"
          fill="#fffdf7"
        />

        {/* 糖霜小点 */}
        <circle cx="30" cy="96" r="2.6" fill="#ff9a5c" />
        <circle cx="92" cy="94" r="2.2" fill="#ff7fa2" />
        <circle cx="86" cy="104" r="2" fill="#ffbe4d" />
        <circle cx="44" cy="64" r="2.2" fill="#ff9a5c" />
        <circle cx="78" cy="66" r="2" fill="#ff7fa2" />

        {/* 蜡烛 */}
        <rect x="43" y="36" width="6" height="24" rx="3" fill="#ff8a1f" />
        <rect x="57" y="30" width="6" height="30" rx="3" fill="#ff6f91" />
        <rect x="71" y="36" width="6" height="24" rx="3" fill="#ffb020" />
        {/* 火苗 */}
        <ellipse cx="46" cy="29" rx="4.2" ry="6.4" fill="#ffd166" />
        <ellipse cx="46" cy="30" rx="2.2" ry="3.6" fill="#fff3cd" />
        <ellipse cx="60" cy="23" rx="4.2" ry="6.4" fill="#ffd166" />
        <ellipse cx="60" cy="24" rx="2.2" ry="3.6" fill="#fff3cd" />
        <ellipse cx="74" cy="29" rx="4.2" ry="6.4" fill="#ffd166" />
        <ellipse cx="74" cy="30" rx="2.2" ry="3.6" fill="#fff3cd" />
      </svg>
    </div>
  );
}

export default BirthdayCake;

import type { SVGProps } from "react";

/**
 * 子瑜的专属符号 —— 一条小鱼。
 *
 * 矢量重绘自她那张模糊的手绘符号图：圆身 + 叉尾 + 一点眼睛。
 * 用 `currentColor` 上色，放在哪里就继承哪里的文字颜色，便于和主题联动。
 */
export function FishSymbol({ size = 24, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* 身体 */}
      <ellipse cx="29" cy="33" rx="19" ry="13.5" />
      {/* 叉尾 */}
      <path d="M47 33 L61 22 M47 33 L61 44 M47 33 L58 33" />
      {/* 背鳍 */}
      <path d="M24 20 C28 13 34 13 37 20" />
      {/* 胸鳍 */}
      <path d="M22 36 C19 41 25 43 28 39" />
      {/* 眼睛 */}
      <circle cx="17" cy="30" r="2.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default FishSymbol;

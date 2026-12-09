import type { SVGProps } from "react";

interface FishSymbolProps extends SVGProps<SVGSVGElement> {
  /** 渲染尺寸（正方形画布），默认 24。 */
  size?: number;
  /** 线条粗细，默认 4.2（以 100 宽的画布为基准）。 */
  weight?: number;
}

/**
 * 刘子瑜的专属符号 —— 那条手绘小鱼。
 *
 * 严格照着她的原图重绘：左边一个不规则的圆身子、一颗小圆点眼睛，
 * 右边两笔交叉成 X 形叉尾。用 `currentColor` 上色，放在哪里就跟随哪里的主题色；
 * 因为是矢量，放大到任何尺寸都清晰。
 */
export function FishSymbol({ size = 24, weight = 4.2, ...rest }: FishSymbolProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 66"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {/* 身子：手绘感的不规则圆 */}
      <path d="M25.5 17.6C34.8 16.2 42.6 21.8 42.8 32.4C43 43.2 36.2 51 25.8 50.8C15.6 50.6 9 44 9.4 33.4C9.8 23 16.6 17.8 25.5 17.6Z" />
      {/* 叉尾：两笔在身子右侧交叉成 X */}
      <path d="M31.5 20.5C42 28.5 54 38.5 71.5 55.5" />
      <path d="M31.5 47.5C42 39.5 54 29.5 71.5 12.5" />
      {/* 眼睛 */}
      <circle cx="24" cy="35" r="2.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default FishSymbol;

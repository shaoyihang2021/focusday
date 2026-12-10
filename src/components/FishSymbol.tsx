import type { SVGProps } from "react";

interface FishSymbolProps extends Omit<SVGProps<SVGSVGElement>, "color"> {
  /** 渲染尺寸（正方形画布），默认 24。 */
  size?: number;
  /** 线条粗细，默认 8（以 120 宽的画布为基准）。 */
  weight?: number;
  /** 鱼的颜色，默认礼物版橘色 #ff8a1f（刘橘）。在彩色底上需要对比时传 color 覆盖。 */
  color?: string;
}

/**
 * 刘子瑜的专属符号 —— 那条手绘小鱼（优化版）。
 *
 * 照着她给的 SVG 重绘：左边一个圆身子、右边两笔交叉成 X 形叉尾，
 * 身子里一颗小圆点眼睛。默认涂成礼物版的橘色（刘橘 #ff8a1f），
 * 放在哪里都是橘色；需要在彩色底上保持对比时，传 `color` 覆盖。
 * 矢量绘制，放大到任何尺寸都清晰。
 */
export function FishSymbol({ size = 24, weight = 8, color = "#ff8a1f", ...rest }: FishSymbolProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      stroke={color}
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {/* 身子上沿 + 叉尾上笔 */}
      <path d="M15,60 C15,53.24 17.32,46.75 21.44,41.97 C25.57,37.19 31.17,34.5 37,34.5 C53,34.5 67,49 78,60 C92.3,73.2 102,84 110,92" />
      {/* 身子下沿 + 叉尾下笔 */}
      <path d="M15,60 C15,66.76 17.32,73.25 21.44,78.03 C25.57,82.81 31.17,85.5 37,85.5 C53,85.5 67,71 78,60 C92.3,46.8 102,36 110,28" />
      {/* 眼睛 */}
      <circle cx="46" cy="60" r="5.8" fill={color} stroke="none" />
    </svg>
  );
}

export default FishSymbol;

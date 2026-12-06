import type { SVGProps } from "react";

/**
 * The real FocusDay app mark, rendered inline so it scales crisply at any size
 * and keeps its rounded-square silhouette (the rounded rect comes from the
 * source `app-icon.svg`, rx = 232 / 1024 ≈ 23%).
 */
export function BrandMark({
  size = 36,
  ...rest
}: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      aria-hidden="true"
      {...rest}
    >
      <defs>
        <linearGradient id="fd-brand-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a6a" />
          <stop offset="0.55" stopColor="#f0492a" />
          <stop offset="1" stopColor="#c62b0a" />
        </linearGradient>
        <radialGradient id="fd-brand-glow" cx="0.3" cy="0.2" r="0.85">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width="1024" height="1024" rx="232" fill="url(#fd-brand-bg)" />
      <rect x="0" y="0" width="1024" height="1024" rx="232" fill="url(#fd-brand-glow)" />

      <circle
        cx="512"
        cy="562"
        r="250"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.32"
        strokeWidth="54"
      />
      <circle
        cx="512"
        cy="562"
        r="250"
        fill="none"
        stroke="#ffffff"
        strokeWidth="54"
        strokeLinecap="round"
        strokeDasharray="1130 441"
        transform="rotate(-90 512 562)"
      />

      <line x1="512" y1="562" x2="512" y2="392" stroke="#ffffff" strokeWidth="52" strokeLinecap="round" />
      <line
        x1="512"
        y1="562"
        x2="648"
        y2="645"
        stroke="#ffffff"
        strokeOpacity="0.92"
        strokeWidth="46"
        strokeLinecap="round"
      />
      <circle cx="512" cy="562" r="33" fill="#ffffff" />

      <rect x="498" y="222" width="28" height="92" rx="14" fill="#eafff2" />
      <ellipse cx="428" cy="248" rx="86" ry="45" fill="#d8fbe6" transform="rotate(-24 428 248)" />
      <ellipse cx="596" cy="248" rx="86" ry="45" fill="#eafff2" transform="rotate(24 596 248)" />
    </svg>
  );
}

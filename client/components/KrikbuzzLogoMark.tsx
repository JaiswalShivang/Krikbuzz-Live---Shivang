"use client";

import { useId } from "react";

interface KrikbuzzLogoMarkProps {
  readonly badgeSize?: number;
  readonly wordmarkSizeClass?: string;
  readonly showWordmark?: boolean;
  readonly showLiveBadge?: boolean;
  readonly stacked?: boolean;
  readonly className?: string;
}

export function KrikbuzzLogoMark({
  badgeSize = 52,
  wordmarkSizeClass = "text-[44px] sm:text-[56px]",
  showWordmark = true,
  showLiveBadge = true,
  stacked = false,
  className = "",
}: KrikbuzzLogoMarkProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const arcGradId = `kb-arc-${safeId}`;
  const sparkGradId = `kb-spark-${safeId}`;
  const bgGradId = `kb-badge-${safeId}`;

  return (
    <div
      className={`inline-flex ${
        stacked
          ? "flex-col items-center text-center"
          : "flex-row items-center gap-2.5"
      } ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        width={badgeSize}
        height={badgeSize}
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#171B24" />
            <stop offset="100%" stopColor="#07080B" />
          </linearGradient>
          <linearGradient id={arcGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F5B700" />
            <stop offset="55%" stopColor="#FF9F1C" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <radialGradient id={sparkGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#F5B700" />
            <stop offset="100%" stopColor="#D91636" stopOpacity="0" />
          </radialGradient>
        </defs>

        <path
          d="M12 4 H54 L60 10 V52 L52 60 H10 L4 54 V12 Z"
          fill={`url(#${bgGradId})`}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="2"
        />
        <path
          d="M14 8 H50"
          stroke="#F5B700"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />

        <g transform="skewX(-12) translate(6, 0)">
          <rect x="20" y="21" width="3.5" height="27" rx="1" fill="#F4F5F7" />
          <rect x="29" y="19" width="3.5" height="29" rx="1" fill="#F4F5F7" />
          <rect x="38" y="21" width="3.5" height="27" rx="1" fill="#F4F5F7" />
          <rect x="19" y="17" width="11" height="2.4" rx="1" fill="#F5B700" />
          <rect x="32" y="17" width="11" height="2.4" rx="1" fill="#22D3EE" />
        </g>

        <path
          d="M10 47 Q28 28 53 16"
          fill="none"
          stroke={`url(#${arcGradId})`}
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <circle cx="49" cy="18" r="7" fill={`url(#${sparkGradId})`} />
        <circle cx="49" cy="18" r="3" fill="#F5B700" stroke="#07080B" strokeWidth="1" />
      </svg>

      {showWordmark && (
        <div
          className={`flex ${
            stacked ? "mt-2.5 flex-col items-center gap-1.5" : "items-center gap-2"
          }`}
        >
          <span
            className={`font-display font-extrabold italic uppercase leading-none tracking-tight text-[#F4F5F7] ${wordmarkSizeClass}`}
          >
            KRIKBUZZ
          </span>
          {showLiveBadge && (
            <span className="inline-flex items-center gap-1.5 rounded-[3px] bg-[#D91636] px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.18em] text-white uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              <span>LIVE</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

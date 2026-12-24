"use client";

import { useId } from "react";
import { getTeamMeta } from "@/lib/teamMeta";

interface TeamCrestProps {
  readonly team: string;
  readonly size?: "xs" | "sm" | "md" | "lg";
}

interface CrestPalette {
  readonly fullName?: string;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly accent: string;
  readonly ring: string;
  readonly text: string;
  readonly emblem: string;
}

const CREST_PALETTES: Record<string, CrestPalette> = {
  IND: {
    bgTop: "#1D4ED8",
    bgBottom: "#0B2563",
    accent: "#FF8A1F",
    ring: "#60A5FA",
    text: "#FFFFFF",
    emblem: "IND",
  },
  AUS: {
    bgTop: "#0F5E36",
    bgBottom: "#08331D",
    accent: "#F5C518",
    ring: "#F5C518",
    text: "#FFFFFF",
    emblem: "AUS",
  },
  ENG: {
    bgTop: "#1E3A8A",
    bgBottom: "#0C1A3E",
    accent: "#E11D48",
    ring: "#60A5FA",
    text: "#FFFFFF",
    emblem: "ENG",
  },
  SA: {
    bgTop: "#047857",
    bgBottom: "#063D2D",
    accent: "#F5C518",
    ring: "#34D399",
    text: "#FFFFFF",
    emblem: "SA",
  },
  NZ: {
    bgTop: "#27303F",
    bgBottom: "#0B1018",
    accent: "#CBD5E1",
    ring: "#94A3B8",
    text: "#FFFFFF",
    emblem: "NZ",
  },
  PAK: {
    bgTop: "#05603A",
    bgBottom: "#02311D",
    accent: "#F8FAFC",
    ring: "#34D399",
    text: "#FFFFFF",
    emblem: "PAK",
  },
  WI: {
    fullName: "West Indies",
    bgTop: "#7B1E3A",
    bgBottom: "#430D1E",
    accent: "#F5C518",
    ring: "#F472B6",
    text: "#FFFFFF",
    emblem: "WI",
  },
  BAN: {
    fullName: "Bangladesh",
    bgTop: "#006A4E",
    bgBottom: "#003C2B",
    accent: "#E11D48",
    ring: "#34D399",
    text: "#FFFFFF",
    emblem: "BAN",
  },
  SL: {
    fullName: "Sri Lanka",
    bgTop: "#1D3B8B",
    bgBottom: "#0C1A42",
    accent: "#F5C518",
    ring: "#FBBF24",
    text: "#FFFFFF",
    emblem: "SL",
  },
  AFG: {
    fullName: "Afghanistan",
    bgTop: "#1E40AF",
    bgBottom: "#0F1E57",
    accent: "#DC2626",
    ring: "#60A5FA",
    text: "#FFFFFF",
    emblem: "AFG",
  },
};

export function TeamCrest({ team, size = "md" }: TeamCrestProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const code = team.toUpperCase().slice(0, 3);
  const meta = getTeamMeta(code);
  const palette: CrestPalette = CREST_PALETTES[code] ?? {
    bgTop: "#1E293B",
    bgBottom: "#0F172A",
    accent: "#F5B700",
    ring: "#94A3B8",
    text: "#FFFFFF",
    emblem: code,
  };

  const dim =
    size === "lg"
      ? "h-12 w-12"
      : size === "md"
        ? "h-10 w-10 sm:h-11 sm:w-11"
        : size === "sm"
          ? "h-7 w-7 sm:h-8 sm:w-8"
          : "h-6 w-6";

  const fontSize = palette.emblem.length === 2 ? "14" : "11.5";
  const gradId = `crest-bg-${safeId}`;
  const clipId = `crest-clip-${safeId}`;

  const displayName = palette.fullName ?? meta.fullName;

  return (
    <span
      role="img"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full shadow-sm ${dim}`}
      title={displayName}
      aria-label={displayName}
    >
      <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bgTop} />
            <stop offset="100%" stopColor={palette.bgBottom} />
          </linearGradient>
          <clipPath id={clipId}>
            <circle cx="20" cy="20" r="18.5" />
          </clipPath>
        </defs>
        <circle cx="20" cy="20" r="19" fill={`url(#${gradId})`} />
        <g clipPath={`url(#${clipId})`}>
          <path
            d="M0 30 L40 16 L40 24 L0 38 Z"
            fill={palette.accent}
            opacity="0.32"
          />
          <rect x="0" y="31.5" width="40" height="8.5" fill={palette.accent} opacity="0.88" />
        </g>
        <circle
          cx="20"
          cy="20"
          r="18.25"
          fill="none"
          stroke={palette.ring}
          strokeWidth="1.75"
          opacity="0.88"
        />
        <text
          x="20"
          y="18.5"
          dominantBaseline="central"
          textAnchor="middle"
          fontFamily="var(--font-space-grotesk), var(--font-inter), sans-serif"
          fontWeight="700"
          fontSize={fontSize}
          letterSpacing="0.04em"
          fill={palette.text}
        >
          {palette.emblem}
        </text>
      </svg>
    </span>
  );
}

"use client";

interface TeamCrestProps {
  readonly team: string;
  readonly size?: "sm" | "md";
}

function getTeamRing(team: string): string {
  switch (team.toUpperCase()) {
    case "IND":
      return "border-[#3B82F6]/70 bg-[#0B234A]";
    case "AUS":
      return "border-[#FBBF24]/70 bg-[#0B2A1A]";
    case "MI":
      return "border-[#38BDF8]/70 bg-[#0A2540]";
    case "CSK":
      return "border-[#FACC15]/75 bg-[#2B2408]";
    default:
      return "border-white/20 bg-slate-800";
  }
}

export function TeamCrest({ team, size = "md" }: TeamCrestProps) {
  const code = team.toUpperCase().slice(0, 3);
  const dim = size === "md" ? "h-10 w-10 sm:h-11 sm:w-11" : "h-8 w-8 sm:h-9 sm:w-9";

  return (
    <span
      className={`relative inline-flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-full border-2 ${dim} ${getTeamRing(code)}`}
      title={code}
      aria-label={code}
    >
      {code === "IND" ? (
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#FF9933" />
          <rect width="36" height="12" y="12" fill="#F8FAFC" />
          <rect width="36" height="12" y="24" fill="#138808" />
          <circle cx="18" cy="18" r="4.2" fill="none" stroke="#1D4ED8" strokeWidth="1.2" />
          <circle cx="18" cy="18" r="1.2" fill="#1D4ED8" />
        </svg>
      ) : code === "AUS" ? (
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="36" fill="#0B3B24" />
          <path d="M0,0 L18,0 L18,18 L0,18 Z" fill="#00247D" />
          <path d="M0,9 L18,9 M9,0 L9,18" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0,9 L18,9 M9,0 L9,18" stroke="#CF142B" strokeWidth="1.8" />
          <circle cx="26" cy="12" r="1.6" fill="#FDE047" />
          <circle cx="29" cy="20" r="1.5" fill="#FDE047" />
          <circle cx="22" cy="25" r="1.8" fill="#FDE047" />
          <circle cx="11" cy="26" r="2.1" fill="#FDE047" />
        </svg>
      ) : code === "MI" ? (
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="36" fill="#004BA0" />
          <path d="M6,26 L18,8 L30,26 Z" fill="none" stroke="#D1AB3E" strokeWidth="2.4" />
          <text
            x="18"
            y="22.5"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="10.5"
            fontWeight="800"
            fontFamily="var(--font-barlow-condensed), sans-serif"
          >
            MI
          </text>
        </svg>
      ) : code === "CSK" ? (
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="36" fill="#F9CD05" />
          <circle cx="18" cy="18" r="13" fill="none" stroke="#0081E9" strokeWidth="2" />
          <text
            x="18"
            y="22"
            textAnchor="middle"
            fill="#0F172A"
            fontSize="10"
            fontWeight="800"
            fontFamily="var(--font-barlow-condensed), sans-serif"
          >
            CSK
          </text>
        </svg>
      ) : (
        <span className="font-display text-xs font-extrabold tracking-wide text-slate-100">
          {code}
        </span>
      )}
    </span>
  );
}

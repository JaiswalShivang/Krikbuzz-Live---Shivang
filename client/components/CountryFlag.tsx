"use client";

export type CountryCode =
  | "IND"
  | "AUS"
  | "NZ"
  | "PAK"
  | "ENG"
  | "SA"
  | "WI"
  | "BAN"
  | "SL"
  | "AFG";

interface CountryFlagProps {
  readonly code: string;
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "w-6 h-4",
  md: "w-8 h-[22px]",
  lg: "w-11 h-[30px]",
};

function normalizeCode(raw: string): CountryCode {
  const upper = raw.trim().toUpperCase();
  if (upper.startsWith("IND")) return "IND";
  if (upper.startsWith("AUS")) return "AUS";
  if (upper.startsWith("NZ")) return "NZ";
  if (upper.startsWith("PAK")) return "PAK";
  if (upper.startsWith("ENG")) return "ENG";
  if (upper.startsWith("SA")) return "SA";
  if (upper.startsWith("WI")) return "WI";
  if (upper.startsWith("BAN")) return "BAN";
  if (upper.startsWith("SL")) return "SL";
  if (upper.startsWith("AFG")) return "AFG";
  return "IND";
}

function renderFlagSvg(code: CountryCode) {
  switch (code) {
    case "IND":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="8" y="0" fill="#FF9933" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#138808" />
          <circle
            cx="18"
            cy="12"
            r="3"
            fill="none"
            stroke="#000080"
            strokeWidth="0.9"
          />
          <circle cx="18" cy="12" r="0.8" fill="#000080" />
        </svg>
      );
    case "AUS":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="24" fill="#012169" />
          <rect width="16" height="11" fill="#012169" />
          <path d="M0 0 L16 11 M16 0 L0 11" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0 0 L16 11 M16 0 L0 11" stroke="#C8102E" strokeWidth="1" />
          <path d="M8 0 V11 M0 5.5 H16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M8 0 V11 M0 5.5 H16" stroke="#C8102E" strokeWidth="1.8" />
          <circle cx="8" cy="17.5" r="2.1" fill="#FFFFFF" />
          <circle cx="26" cy="5.5" r="1.2" fill="#FFFFFF" />
          <circle cx="22.5" cy="10" r="1.1" fill="#FFFFFF" />
          <circle cx="30" cy="9.5" r="1.1" fill="#FFFFFF" />
          <circle cx="26.5" cy="14" r="1" fill="#FFFFFF" />
          <circle cx="26" cy="19" r="1.3" fill="#FFFFFF" />
        </svg>
      );
    case "NZ":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="24" fill="#012169" />
          <path d="M0 0 L16 11 M16 0 L0 11" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0 0 L16 11 M16 0 L0 11" stroke="#C8102E" strokeWidth="1" />
          <path d="M8 0 V11 M0 5.5 H16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M8 0 V11 M0 5.5 H16" stroke="#C8102E" strokeWidth="1.8" />
          <circle cx="26" cy="5.5" r="1.6" fill="#FFFFFF" />
          <circle cx="26" cy="5.5" r="1.1" fill="#CC142B" />
          <circle cx="22" cy="10.5" r="1.5" fill="#FFFFFF" />
          <circle cx="22" cy="10.5" r="1" fill="#CC142B" />
          <circle cx="30" cy="10" r="1.5" fill="#FFFFFF" />
          <circle cx="30" cy="10" r="1" fill="#CC142B" />
          <circle cx="26" cy="18" r="1.8" fill="#FFFFFF" />
          <circle cx="26" cy="18" r="1.2" fill="#CC142B" />
        </svg>
      );
    case "PAK":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="9" height="24" x="0" fill="#FFFFFF" />
          <rect width="27" height="24" x="9" fill="#01411C" />
          <circle cx="23.5" cy="12" r="5.2" fill="#FFFFFF" />
          <circle cx="25.2" cy="10.8" r="4.3" fill="#01411C" />
          <polygon
            points="26.5,8.5 27.3,10.2 29.1,10.4 27.7,11.6 28.1,13.4 26.5,12.5 24.9,13.4 25.3,11.6 23.9,10.4 25.7,10.2"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "ENG":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="24" fill="#FFFFFF" />
          <rect x="15.5" y="0" width="5" height="24" fill="#CE1124" />
          <rect x="0" y="9.5" width="36" height="5" fill="#CE1124" />
        </svg>
      );
    case "SA":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#E03C31" />
          <rect width="36" height="12" y="12" fill="#001489" />
          <path d="M0 0 L15 12 L0 24 Z" fill="#000000" />
          <path
            d="M0 0 L15.5 12 L36 12 M0 24 L15.5 12"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="5.2"
          />
          <path
            d="M0 0 L15.5 12 L36 12 M0 24 L15.5 12"
            fill="none"
            stroke="#007749"
            strokeWidth="3.4"
          />
          <path
            d="M0 2.5 L11.5 12 L0 21.5"
            fill="none"
            stroke="#FFB81C"
            strokeWidth="1.6"
          />
        </svg>
      );
    case "WI":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="24" fill="#7B0D2B" />
          <circle
            cx="18"
            cy="12"
            r="6.2"
            fill="none"
            stroke="#F5B700"
            strokeWidth="1.4"
          />
          <rect x="16" y="8" width="1.1" height="8" fill="#F5B700" />
          <rect x="18.2" y="8" width="1.1" height="8" fill="#F5B700" />
          <path d="M14 14 Q18 10 22 14" stroke="#22D3EE" strokeWidth="1.3" fill="none" />
        </svg>
      );
    case "BAN":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="24" fill="#006A4E" />
          <circle cx="16" cy="12" r="6" fill="#F42A41" />
        </svg>
      );
    case "SL":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="24" fill="#FFBE29" />
          <rect x="2" y="2" width="5" height="20" fill="#00534E" />
          <rect x="7" y="2" width="5" height="20" fill="#EB7400" />
          <rect x="14" y="2" width="20" height="20" fill="#8D153A" />
          <circle cx="24" cy="12" r="4.2" fill="#FFBE29" />
          <rect x="20" y="10.5" width="7" height="3" rx="1" fill="#8D153A" />
        </svg>
      );
    case "AFG":
      return (
        <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
          <rect width="12" height="24" x="0" fill="#000000" />
          <rect width="12" height="24" x="12" fill="#D32011" />
          <rect width="12" height="24" x="24" fill="#007A36" />
          <circle
            cx="18"
            cy="12"
            r="3.6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.2"
          />
        </svg>
      );
  }
}

export function CountryFlag({
  code,
  size = "sm",
  className = "",
}: CountryFlagProps) {
  const normalized = normalizeCode(code);
  return (
    <span
      role="img"
      aria-label={`${normalized} flag`}
      className={`relative inline-flex shrink-0 overflow-hidden rounded-[3px] ring-1 ring-inset ring-white/[0.16] ${SIZE_CLASSES[size]} ${className}`}
    >
      {renderFlagSvg(normalized)}
    </span>
  );
}

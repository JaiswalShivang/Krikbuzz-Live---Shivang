"use client";

import { useState } from "react";
import Image from "next/image";
import { User } from "lucide-react";
import { getPlayerPhotoUrl } from "@/lib/playerPhotos";
import { getTeamMeta } from "@/lib/teamMeta";

interface PlayerAvatarProps {
  readonly name: string;
  readonly teamCode?: string;
  readonly size?: "xs" | "sm" | "md";
  readonly accent?: "amber" | "cyan" | "neutral";
}

function getInitials(name: string): string {
  const parts = name
    .replaceAll(".", " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SIZE_CLASSES: Record<"xs" | "sm" | "md", string> = {
  xs: "h-5 w-5 text-[8px]",
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-xs",
};

const SIZE_PX: Record<"xs" | "sm" | "md", number> = {
  xs: 20,
  sm: 28,
  md: 36,
};

const RING_CLASSES: Record<"amber" | "cyan" | "neutral", string> = {
  amber: "border-[#F5B700]/75 shadow-[0_0_10px_rgba(245,183,0,0.18)]",
  cyan: "border-[#22D3EE]/70 shadow-[0_0_10px_rgba(34,211,238,0.16)]",
  neutral: "border-white/20",
};

export function PlayerAvatar({
  name,
  teamCode,
  size = "md",
  accent = "neutral",
}: PlayerAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const isPlaceholder = !name.trim() || name.trim().toLowerCase() === "waiting";
  const photoUrl = isPlaceholder ? null : getPlayerPhotoUrl(name);
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl;
  const teamMeta = teamCode ? getTeamMeta(teamCode) : null;
  const initials = getInitials(name);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border-[1.5px] bg-[#0B0E14] ${SIZE_CLASSES[size]} ${RING_CLASSES[accent]}`}
    >
      {showPhoto && photoUrl ? (
        <Image
          src={photoUrl}
          alt={name}
          width={SIZE_PX[size]}
          height={SIZE_PX[size]}
          unoptimized
          onError={() => setFailedUrl(photoUrl)}
          className="h-full w-full object-cover object-top"
        />
      ) : isPlaceholder ? (
        <div
          className="flex h-full w-full items-center justify-center bg-[#171B24] text-[#9CA3AF]"
          aria-hidden="true"
        >
          <User className={size === "xs" ? "h-3 w-3" : size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </div>
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center font-display font-extrabold tracking-wide ${
            teamMeta ? teamMeta.medallionClass : "bg-[#171B24] text-[#F4F5F7]"
          }`}
          aria-hidden="true"
        >
          {initials}
        </div>
      )}
    </div>
  );
}

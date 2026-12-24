"use client";

import { useState } from "react";
import Image from "next/image";
import { CountryFlag } from "@/components/CountryFlag";
import { getPlayerPhotoUrl } from "@/lib/playerPhotos";
import { getTeamMeta } from "@/lib/teamMeta";

interface SquadsGridProps {
  readonly teamA: string;
  readonly teamB: string;
  readonly battingTeam: string;
  readonly currentBatter: string | null;
  readonly currentBowler: string | null;
}

export function SquadsGrid({
  teamA,
  teamB,
  battingTeam,
  currentBatter,
  currentBowler,
}: SquadsGridProps) {
  const codeA = teamA.toUpperCase();
  const codeB = teamB.toUpperCase();
  const defaultCode = battingTeam.toUpperCase() === codeB ? codeB : codeA;
  const [selectedCode, setSelectedCode] = useState<string>(defaultCode);
  const [failedPhotos, setFailedPhotos] = useState<Readonly<Record<string, boolean>>>(
    {},
  );

  const effectiveCode =
    selectedCode === codeA || selectedCode === codeB ? selectedCode : defaultCode;
  const metaA = getTeamMeta(codeA);
  const metaB = getTeamMeta(codeB);
  const activeMeta = effectiveCode === codeA ? metaA : metaB;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg border border-white/[0.08] bg-[#07080B] p-1"
          role="tablist"
          aria-label="Select team squad"
        >
          {[metaA, metaB].map((meta) => {
            const active = effectiveCode === meta.code;
            return (
              <button
                key={meta.code}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCode(meta.code)}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#F5B700] text-[#07080B]"
                    : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                }`}
              >
                <CountryFlag code={meta.code} size="sm" />
                <span>{meta.fullName}</span>
              </button>
            );
          })}
        </div>

        <span className="text-xs text-[#9CA3AF]">
          Playing XI · Live badge marks active players
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {activeMeta.squad.map((player) => {
          const isStriker = currentBatter === player.name;
          const isBowler = currentBowler === player.name;
          const isLive = isStriker || isBowler;
          const photoUrl = failedPhotos[player.name]
            ? null
            : getPlayerPhotoUrl(player.name);

          return (
            <div
              key={player.name}
              className={`relative flex items-center gap-3 rounded-xl border p-2.5 transition lg:flex-col lg:items-center lg:p-3 lg:text-center ${
                isLive
                  ? "border-[#F5B700]/60 bg-[#171B24]"
                  : "border-white/[0.08] bg-[#101218]"
              }`}
            >
              {isLive && (
                <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-[#F5B700]/16 px-1.5 py-0.5 font-mono text-[8.5px] font-bold tracking-wider text-[#F5B700] uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F5B700] animate-pulse" />
                  <span className="hidden lg:inline">
                    {isStriker ? "BAT" : "BOWL"}
                  </span>
                </span>
              )}

              <div className="relative h-12 w-12 shrink-0">
                <div
                  className={`h-full w-full overflow-hidden rounded-full border-2 shadow-md ${
                    isLive
                      ? "border-[#F5B700]"
                      : activeMeta.code === "IND"
                        ? "border-[#22D3EE]/50"
                        : "border-[#F5B700]/45"
                  } bg-[#171B24]`}
                >
                  {photoUrl ? (
                    <Image
                      src={photoUrl}
                      alt={player.name}
                      width={48}
                      height={48}
                      unoptimized
                      onError={() =>
                        setFailedPhotos((prev) => ({
                          ...prev,
                          [player.name]: true,
                        }))
                      }
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center font-display text-base font-extrabold tracking-wide ${activeMeta.medallionClass}`}
                      aria-hidden="true"
                    >
                      {player.initials}
                    </div>
                  )}
                </div>
                <span
                  className={`absolute -right-1 -bottom-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border px-1 font-mono text-[9px] font-bold tabular-nums ${activeMeta.numberClass}`}
                >
                  {player.number}
                </span>
              </div>

              <div className="min-w-0 lg:w-full">
                <div className="truncate text-xs font-semibold text-[#F5F7FA]">
                  {player.name}
                </div>
                <div className="mt-0.5 truncate text-[10.5px] text-[#9CA3AF]">
                  {player.role}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

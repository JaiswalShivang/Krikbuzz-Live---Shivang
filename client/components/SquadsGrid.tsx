"use client";

import { useState } from "react";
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
                className={`rounded-md px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#F5B700] text-[#07080B] shadow-[0_0_12px_rgba(245,183,0,0.28)]"
                    : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                }`}
              >
                {meta.fullName}
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[10.5px] text-[#9AA7B8]">
          {activeMeta.squad.length} Players · Live dot marks active crease/bowler
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {activeMeta.squad.map((player) => {
          const isStriker = currentBatter === player.name;
          const isBowler = currentBowler === player.name;
          const isLive = isStriker || isBowler;

          return (
            <div
              key={player.name}
              className={`relative rounded-xl border p-3 text-center transition ${
                isLive
                  ? "border-[#F5B700]/45 bg-[#171B24]"
                  : "border-white/[0.08] bg-[#101218]"
              }`}
            >
              {isLive && (
                <span
                  role="img"
                  className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#F5B700] shadow-[0_0_8px_rgba(245,183,0,0.7)] animate-pulse"
                  title={isStriker ? "Current striker" : "Current bowler"}
                  aria-label={isStriker ? "Current striker" : "Current bowler"}
                />
              )}

              <div className="relative mx-auto h-12 w-12">
                <div
                  className={`flex h-full w-full items-center justify-center rounded-full border-2 font-display text-base font-extrabold tracking-wide shadow-md ${activeMeta.medallionClass}`}
                  aria-hidden="true"
                >
                  {player.initials}
                </div>
                <span
                  className={`absolute -right-1 -bottom-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border px-1 font-mono text-[9px] font-bold tabular-nums ${activeMeta.numberClass}`}
                >
                  {player.number}
                </span>
              </div>

              <div className="mt-2.5 truncate text-xs font-semibold text-[#F5F7FA]">
                {player.name}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-[#9AA7B8]">
                {player.role}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

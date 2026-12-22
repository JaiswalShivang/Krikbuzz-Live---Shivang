"use client";

import { useMemo, useState } from "react";
import { BarChart3, ListOrdered } from "lucide-react";
import { InningsWormSparkline } from "@/components/InningsWormSparkline";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  deriveInningsBattingStats,
  deriveInningsBowlingStats,
  deriveOverSummaries,
} from "@/lib/scorecardStats";

type DrawerTab = "SCORECARD" | "OVER_CHART";

interface ScorecardDrawerProps {
  readonly open: boolean;
}

export function ScorecardDrawer({ open }: ScorecardDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("SCORECARD");
  const [selectedOver, setSelectedOver] = useState<number | null>(null);

  const view = useActiveMatchView();
  const { balls, scorecard, totalOvers, teamA } = view;

  const activeInnings = scorecard?.currentInnings ?? 1;
  const maxOvers = scorecard?.totalOvers ?? totalOvers;
  const battingTeam = scorecard?.battingTeam ?? teamA;

  const battingRows = useMemo(
    () =>
      deriveInningsBattingStats(
        balls,
        activeInnings,
        scorecard?.currentBatter ?? null,
      ),
    [balls, activeInnings, scorecard?.currentBatter],
  );

  const bowlingRows = useMemo(
    () => deriveInningsBowlingStats(balls, activeInnings),
    [balls, activeInnings],
  );

  const overSummaries = useMemo(
    () => deriveOverSummaries(balls, activeInnings, maxOvers),
    [balls, activeInnings, maxOvers],
  );

  const maxOverRuns = useMemo(() => {
    const highest = overSummaries.reduce(
      (max, entry) => Math.max(max, entry.runs),
      0,
    );
    return Math.max(highest, 12);
  }, [overSummaries]);

  const peakRuns = useMemo(
    () =>
      overSummaries.reduce((max, entry) => Math.max(max, entry.runs), 0),
    [overSummaries],
  );

  const activeTooltipOver = useMemo(() => {
    if (selectedOver === null) {
      return null;
    }
    return overSummaries.find((entry) => entry.over === selectedOver) ?? null;
  }, [selectedOver, overSummaries]);

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
      aria-hidden={!open}
    >
      <div className="overflow-hidden">
        <div className="mt-3 border-t border-white/[0.06] pt-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div
              className="inline-flex rounded-lg bg-[#0B0F17] p-0.5 border border-white/[0.06]"
              role="tablist"
              aria-label="Scorecard views"
            >
              <button
                type="button"
                role="tab"
                tabIndex={open ? 0 : -1}
                aria-selected={drawerTab === "SCORECARD"}
                onClick={() => setDrawerTab("SCORECARD")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  drawerTab === "SCORECARD"
                    ? "bg-white/[0.1] text-[#F3F6FA] shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>Scorecard</span>
              </button>
              <button
                type="button"
                role="tab"
                tabIndex={open ? 0 : -1}
                aria-selected={drawerTab === "OVER_CHART"}
                onClick={() => setDrawerTab("OVER_CHART")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  drawerTab === "OVER_CHART"
                    ? "bg-white/[0.1] text-[#F3F6FA] shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Over Chart</span>
              </button>
            </div>

            <span className="text-[11px] text-slate-400">
              {battingTeam} · Innings{" "}
              <span className="font-mono tabular-nums">{activeInnings}</span>
            </span>
          </div>

          {drawerTab === "SCORECARD" ? (
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-lg border border-white/[0.05] bg-[#0B0F17]/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.05] text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Batter</th>
                      <th className="px-2 py-2 text-right font-medium">R</th>
                      <th className="px-2 py-2 text-right font-medium">B</th>
                      <th className="px-2 py-2 text-right font-medium">4s</th>
                      <th className="px-2 py-2 text-right font-medium">6s</th>
                      <th className="px-3 py-2 text-right font-medium">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {battingRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-4 text-center text-slate-500"
                        >
                          No batting data yet.
                        </td>
                      </tr>
                    ) : (
                      battingRows.map((row) => (
                        <tr
                          key={row.name}
                          className={
                            row.isOut
                              ? "text-slate-500"
                              : "text-slate-200"
                          }
                        >
                          <td className="px-3 py-2 font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              {row.isStriker && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00E599]"
                                  aria-hidden="true"
                                />
                              )}
                              <span>
                                {row.name}
                                {row.isStriker ? "*" : ""}
                              </span>
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums">
                            {row.runs}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.balls}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.fours}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.sixes}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.strikeRate.toFixed(0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-lg border border-white/[0.05] bg-[#0B0F17]/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.05] text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Bowler</th>
                      <th className="px-2 py-2 text-right font-medium">O</th>
                      <th className="px-2 py-2 text-right font-medium">R</th>
                      <th className="px-2 py-2 text-right font-medium">W</th>
                      <th className="px-2 py-2 text-right font-medium">Econ</th>
                      <th className="px-3 py-2 text-right font-medium">Dots</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {bowlingRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-4 text-center text-slate-500"
                        >
                          No bowling data yet.
                        </td>
                      </tr>
                    ) : (
                      bowlingRows.map((row) => (
                        <tr key={row.name} className="text-slate-200">
                          <td className="px-3 py-2 font-medium">{row.name}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.overs}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            {row.runs}
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-mono font-semibold tabular-nums ${
                              row.wickets > 0
                                ? "text-[#FF3B4E]"
                                : "text-slate-400"
                            }`}
                          >
                            {row.wickets}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.economy.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-400">
                            {row.dots}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-white/[0.05] bg-[#0B0F17]/60 px-3 py-3">
              <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>Runs per over</span>
                {activeTooltipOver ? (
                  <span className="font-medium text-slate-200">
                    Ov{" "}
                    <span className="font-mono tabular-nums">
                      {activeTooltipOver.over + 1}
                    </span>
                    :{" "}
                    <span className="font-mono tabular-nums text-[#FFB020]">
                      {activeTooltipOver.runs}
                    </span>{" "}
                    runs ·{" "}
                    <span className="font-mono tabular-nums text-[#FF3B4E]">
                      {activeTooltipOver.wickets}
                    </span>{" "}
                    wkt
                  </span>
                ) : (
                  <span className="text-slate-500">
                    Hover or tap a bar for details
                  </span>
                )}
              </div>

              <svg
                viewBox="0 0 420 140"
                className="h-36 w-full select-none"
                role="img"
                aria-label="Runs per over chart"
              >
                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 112 - ratio * 84;
                  return (
                    <line
                      key={ratio}
                      x1="20"
                      y1={y}
                      x2="404"
                      y2={y}
                      stroke="rgba(255,255,255,0.05)"
                      strokeWidth="1"
                    />
                  );
                })}

                {Array.from({ length: maxOvers }, (_, overIdx) => {
                  const summary = overSummaries.find(
                    (entry) => entry.over === overIdx,
                  );
                  const runs = summary?.runs ?? 0;
                  const wickets = summary?.wickets ?? 0;
                  const isPeak =
                    summary !== undefined && peakRuns > 0 && runs === peakRuns;
                  const slotWidth = 384 / Math.max(maxOvers, 1);
                  const barWidth = Math.min(44, slotWidth * 0.58);
                  const x = 20 + overIdx * slotWidth + (slotWidth - barWidth) / 2;
                  const barHeight =
                    runs > 0 ? Math.max(6, (runs / maxOverRuns) * 82) : 2;
                  const y = 112 - barHeight;
                  const fill = !summary
                    ? "rgba(255,255,255,0.06)"
                    : isPeak
                      ? "#FFB020"
                      : "#00E599";

                  return (
                    <g
                      key={overIdx}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        summary ? setSelectedOver(overIdx) : setSelectedOver(null)
                      }
                      onMouseLeave={() => setSelectedOver(null)}
                      onClick={() =>
                        summary
                          ? setSelectedOver((prev) =>
                              prev === overIdx ? null : overIdx,
                            )
                          : undefined
                      }
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx="4"
                        fill={fill}
                        opacity={summary ? (isPeak ? 0.92 : 0.72) : 0.4}
                      />

                      {summary &&
                        Array.from({ length: wickets }, (_, wIdx) => (
                          <circle
                            key={wIdx}
                            cx={x + barWidth / 2}
                            cy={y - 9 - wIdx * 10}
                            r="3.6"
                            fill="#FF3B4E"
                            stroke="#090C10"
                            strokeWidth="1"
                          />
                        ))}

                      <text
                        x={x + barWidth / 2}
                        y="129"
                        textAnchor="middle"
                        fill="#8B98A9"
                        fontSize="10"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        Ov {overIdx + 1}
                      </text>

                      {summary && (
                        <text
                          x={x + barWidth / 2}
                          y={Math.min(y + 14, 107)}
                          textAnchor="middle"
                          fill={barHeight >= 18 ? "#090C10" : "#E2E8F0"}
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          {runs}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              <div className="mt-3 border-t border-white/[0.06] pt-3">
                <div className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase text-zinc-400">
                  Innings Worm Progression
                </div>
                <InningsWormSparkline
                  balls={balls}
                  totalOvers={maxOvers}
                  currentInnings={activeInnings}
                  battingTeam={battingTeam}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

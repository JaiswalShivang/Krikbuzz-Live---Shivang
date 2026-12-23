"use client";

import { useMemo, useState } from "react";
import { BarChart3, Layers, ListOrdered } from "lucide-react";
import { MatchGraphs } from "@/components/MatchGraphs";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { getBallChipClasses, getBallChipLabel, getBallTone } from "@/lib/ballFormat";
import { pluralize } from "@/lib/formatHelpers";
import {
  deriveInningsBattingStats,
  deriveInningsBowlingStats,
  deriveOverSummaries,
} from "@/lib/scorecardStats";

type DrawerTab = "SCORECARD" | "GRAPHS" | "OVERS";

interface ScorecardDrawerProps {
  readonly open: boolean;
}

export function ScorecardDrawer({ open }: ScorecardDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("SCORECARD");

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

  const overCards = useMemo(() => {
    return overSummaries
      .map((summary) => {
        const overBalls = balls
          .filter((b) => b.innings === activeInnings && b.over === summary.over)
          .sort((a, b) => a.seq - b.seq);
        const bowlers = Array.from(new Set(overBalls.map((b) => b.bowler)));
        return {
          ...summary,
          bowlerLabel: bowlers.join(" / ") || "Bowler",
          overBalls,
        };
      })
      .reverse();
  }, [overSummaries, balls, activeInnings]);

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
                aria-selected={drawerTab === "GRAPHS"}
                onClick={() => setDrawerTab("GRAPHS")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  drawerTab === "GRAPHS"
                    ? "bg-white/[0.1] text-[#F3F6FA] shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Graphs</span>
              </button>
              <button
                type="button"
                role="tab"
                tabIndex={open ? 0 : -1}
                aria-selected={drawerTab === "OVERS"}
                onClick={() => setDrawerTab("OVERS")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  drawerTab === "OVERS"
                    ? "bg-white/[0.1] text-[#F3F6FA] shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Overs</span>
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
          ) : drawerTab === "GRAPHS" ? (
            <MatchGraphs
              balls={balls}
              totalOvers={maxOvers}
              currentInnings={activeInnings}
              battingTeam={battingTeam}
            />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {overCards.length === 0 ? (
                <div className="col-span-full rounded-lg border border-white/[0.06] bg-[#0B0F17]/60 px-4 py-6 text-center text-xs text-zinc-400">
                  Over summaries appear once bowling begins.
                </div>
              ) : (
                overCards.map((card) => (
                  <div
                    key={`${card.innings}-${card.over}`}
                    className="rounded-lg border border-white/[0.06] bg-[#0B0F17]/65 px-3 py-2.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold uppercase text-white">
                        Over {card.over + 1} · {card.bowlerLabel}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-zinc-300">
                        {pluralize(card.runs, "run")} ·{" "}
                        {pluralize(card.wickets, "wkt")}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {card.overBalls.map((ball) => {
                        const tone = getBallTone(ball);
                        return (
                          <span
                            key={ball.seq}
                            className={`inline-flex h-6 min-w-6 items-center justify-center rounded px-1 font-mono text-[10.5px] font-bold tabular-nums ${getBallChipClasses(tone)}`}
                          >
                            {getBallChipLabel(ball)}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

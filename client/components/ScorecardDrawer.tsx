"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Layers, ListOrdered, Users, X } from "lucide-react";
import { MatchGraphs } from "@/components/MatchGraphs";
import { SquadsGrid } from "@/components/SquadsGrid";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { getBallChipClasses, getBallChipLabel, getBallTone } from "@/lib/ballFormat";
import { pluralize } from "@/lib/formatHelpers";
import {
  deriveInningsBattingStats,
  deriveInningsBowlingStats,
  deriveOverSummaries,
} from "@/lib/scorecardStats";

export type DrawerTab = "SCORECARD" | "GRAPHS" | "OVERS" | "SQUADS";

interface ScorecardDrawerProps {
  readonly open: boolean;
  readonly preferredTab?: DrawerTab | null;
  readonly onClose?: () => void;
  readonly hideTabBar?: boolean;
}

export function ScorecardDrawer({
  open,
  preferredTab = null,
  onClose,
  hideTabBar = false,
}: ScorecardDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("SCORECARD");

  useEffect(() => {
    if (open && preferredTab) {
      queueMicrotask(() => setDrawerTab(preferredTab));
    }
  }, [open, preferredTab]);

  const view = useActiveMatchView();
  const { balls, scorecard, totalOvers, teamA, teamB } = view;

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

  const tabs: readonly {
    readonly id: DrawerTab;
    readonly label: string;
    readonly Icon: typeof ListOrdered;
  }[] = [
    { id: "SCORECARD", label: "Scorecard", Icon: ListOrdered },
    { id: "GRAPHS", label: "Graphs", Icon: BarChart3 },
    { id: "OVERS", label: "Overs", Icon: Layers },
    { id: "SQUADS", label: "Squads", Icon: Users },
  ];

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
      aria-hidden={!open}
    >
      <div className="overflow-hidden">
        <div
          className={`slim-scroll ${
            hideTabBar
              ? "bg-transparent"
              : "mt-1 border-t border-white/[0.08] bg-[#0D1017] pt-3 pb-3 lg:max-h-[min(460px,calc(100dvh-180px))] lg:overflow-y-auto"
          }`}
        >
          {!hideTabBar && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08]">
              <div
                className="grid w-full grid-cols-4 items-center lg:flex lg:w-auto lg:gap-1"
                role="tablist"
                aria-label="Scorecard views"
              >
                {tabs.map(({ id, label, Icon }) => {
                  const active = drawerTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      tabIndex={open ? 0 : -1}
                      aria-selected={active}
                      onClick={() => setDrawerTab(id)}
                      className={`relative inline-flex items-center justify-center gap-1 whitespace-nowrap px-1.5 py-2 text-[11px] font-semibold transition-colors cursor-pointer sm:text-xs lg:shrink-0 lg:justify-start lg:gap-1.5 lg:px-3 ${
                        active
                          ? "text-[#F5B700]"
                          : "text-[#9CA3AF] hover:text-[#F4F5F7]"
                      }`}
                    >
                      <Icon className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                      <span>{label}</span>
                      {active && (
                        <span
                          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] bg-[#F5B700] shadow-[0_0_10px_rgba(245,183,0,0.45)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 px-1 pt-2.5 pb-1.5 lg:pt-0 lg:pb-2">
                {drawerTab !== "SQUADS" && (
                  <span className="text-[11px] font-medium text-[#9CA3AF]">
                    {battingTeam} · Innings{" "}
                    <span className="font-mono font-semibold tabular-nums text-[#F4F5F7]">
                      {activeInnings}
                    </span>
                  </span>
                )}
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    tabIndex={open ? 0 : -1}
                    aria-label="Close scorecard drawer"
                    className="hidden h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] bg-[#171B24] text-[#9CA3AF] transition hover:border-white/20 hover:text-white cursor-pointer lg:inline-flex"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {drawerTab === "SCORECARD" ? (
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#07080B]/85">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.08] text-[10px] font-semibold uppercase tracking-wider text-[#9AA7B8]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Batter</th>
                      <th className="px-2 py-2 text-right font-medium">R</th>
                      <th className="px-2 py-2 text-right font-medium">B</th>
                      <th className="px-2 py-2 text-right font-medium">4s</th>
                      <th className="px-2 py-2 text-right font-medium">6s</th>
                      <th className="px-3 py-2 text-right font-medium">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {battingRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-4 text-center text-[#9AA7B8]"
                        >
                          No batting data yet.
                        </td>
                      </tr>
                    ) : (
                      battingRows.map((row) => (
                        <tr
                          key={row.name}
                          className={
                            row.isOut ? "text-[#9AA7B8]" : "text-[#F5F7FA]"
                          }
                        >
                          <td className="px-3 py-2 font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              {row.isStriker && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5B700]"
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className={
                                  row.isOut ? "text-[#9CA3AF]" : undefined
                                }
                              >
                                {row.name}
                                {row.isStriker ? "*" : ""}
                              </span>
                              {row.isOut && (
                                <span className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[9px] font-semibold tracking-wider uppercase text-[#9CA3AF]">
                                  out
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-bold tabular-nums">
                            {row.runs}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#9AA7B8]">
                            {row.balls}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#22D3EE]">
                            {row.fours}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#F5B700]">
                            {row.sixes}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#9AA7B8]">
                            {row.strikeRate.toFixed(0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#07080B]/85">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.08] text-[10px] font-semibold uppercase tracking-wider text-[#9AA7B8]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Bowler</th>
                      <th className="px-2 py-2 text-right font-medium">O</th>
                      <th className="px-2 py-2 text-right font-medium">R</th>
                      <th className="px-2 py-2 text-right font-medium">W</th>
                      <th className="px-2 py-2 text-right font-medium">Econ</th>
                      <th className="px-3 py-2 text-right font-medium">Dots</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {bowlingRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-4 text-center text-[#9AA7B8]"
                        >
                          No bowling data yet.
                        </td>
                      </tr>
                    ) : (
                      bowlingRows.map((row) => (
                        <tr key={row.name} className="text-[#F5F7FA]">
                          <td className="px-3 py-2 font-medium">{row.name}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#9AA7B8]">
                            {row.overs}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            {row.runs}
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-mono font-bold tabular-nums ${
                              row.wickets > 0
                                ? "text-[#F43F5E]"
                                : "text-[#9CA3AF]"
                            }`}
                          >
                            {row.wickets}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#9AA7B8]">
                            {row.economy.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#9AA7B8]">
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
          ) : drawerTab === "SQUADS" ? (
            <SquadsGrid
              teamA={teamA}
              teamB={teamB}
              battingTeam={battingTeam}
              currentBatter={scorecard?.currentBatter ?? null}
              currentBowler={scorecard?.currentBowler ?? null}
            />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {overCards.length === 0 ? (
                <div className="col-span-full rounded-xl border border-white/[0.08] bg-[#07080B]/80 px-4 py-6 text-center text-xs text-[#9CA3AF]">
                  Over summaries appear once bowling begins.
                </div>
              ) : (
                overCards.map((card) => (
                  <div
                    key={`${card.innings}-${card.over}`}
                    className="rounded-xl border border-white/[0.08] bg-[#07080B]/85 px-3 py-2.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold uppercase text-[#F5F7FA]">
                        Over {card.over + 1} · {card.bowlerLabel}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-[#9AA7B8]">
                        {pluralize(card.runs, "run")} ·{" "}
                        {pluralize(card.wickets, "wkt")}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {card.overBalls.map((ball) => {
                        const tone = getBallTone(ball);
                        return (
                          <span
                            key={ball.seq}
                            className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-mono text-[10.5px] tabular-nums ${getBallChipClasses(tone)}`}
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

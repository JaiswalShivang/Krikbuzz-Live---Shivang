"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Sparkles } from "lucide-react";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
  stripOverPrefix,
} from "@/lib/ballFormat";
import { pluralize } from "@/lib/formatHelpers";
import { deriveOverSummaries } from "@/lib/scorecardStats";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord } from "@/types/krikbuzz";

type FeedFilter = "ALL" | "BOUNDARIES" | "WICKETS";

interface LiveFeedPanelProps {
  readonly speakingSeq: number | null;
  readonly showSummaries?: boolean;
  readonly compactDesktop?: boolean;
  readonly jumpSignal?: number;
}

interface OverGroup {
  readonly key: string;
  readonly innings: number;
  readonly over: number;
  readonly bowlerLabel: string;
  readonly runs: number;
  readonly wickets: number;
  readonly totalRunsAfter: number;
  readonly totalWicketsAfter: number;
  readonly balls: readonly BallRecord[];
}

export function LiveFeedPanel({
  speakingSeq,
  showSummaries = true,
  compactDesktop = false,
  jumpSignal = 0,
}: LiveFeedPanelProps) {
  const [filter, setFilter] = useState<FeedFilter>("ALL");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const view = useActiveMatchView();
  const { balls, lastSeq, totalOvers, scorecard, teamA, teamB, inningsSummaries } = view;
  const connectionStatus = useMatchStore((state) => state.connectionStatus);

  useEffect(() => {
    if (jumpSignal > 0 && scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [jumpSignal]);

  const maxOvers = scorecard?.totalOvers ?? totalOvers;
  const activeInnings = scorecard?.currentInnings ?? 1;

  const filterCounts = useMemo(() => {
    let fours = 0;
    let sixes = 0;
    let wickets = 0;
    for (const ball of balls) {
      if (ball.runs === 4) fours += 1;
      if (ball.runs === 6) sixes += 1;
      if (ball.isWicket) wickets += 1;
    }
    return { fours, sixes, boundaries: fours + sixes, wickets };
  }, [balls]);

  const orderedBalls = useMemo(() => {
    const filtered =
      filter === "BOUNDARIES"
        ? balls.filter((b) => b.runs === 4 || b.runs === 6)
        : filter === "WICKETS"
          ? balls.filter((b) => b.isWicket)
          : balls;
    return [...filtered].sort((a, b) => b.seq - a.seq);
  }, [balls, filter]);

  const overSummariesByKey = useMemo(() => {
    const map = new Map<
      string,
      {
        runs: number;
        wickets: number;
        totalRunsAfter: number;
        totalWicketsAfter: number;
      }
    >();
    for (const inn of [1, 2]) {
      for (const s of deriveOverSummaries(balls, inn, maxOvers)) {
        map.set(`${inn}:${s.over}`, s);
      }
    }
    return map;
  }, [balls, maxOvers]);

  const overGroups = useMemo<readonly OverGroup[]>(() => {
    const groups: OverGroup[] = [];
    const byKey = new Map<string, BallRecord[]>();
    const order: string[] = [];

    for (const ball of orderedBalls) {
      const key = `${ball.innings}:${ball.over}`;
      let list = byKey.get(key);
      if (!list) {
        list = [];
        byKey.set(key, list);
        order.push(key);
      }
      list.push(ball);
    }

    for (const key of order) {
      const list = byKey.get(key)!;
      const first = list[0]!;
      const allInOver = balls.filter(
        (b) => b.innings === first.innings && b.over === first.over,
      );
      const bowlers = Array.from(new Set(allInOver.map((b) => b.bowler)));
      const summary = overSummariesByKey.get(key);
      groups.push({
        key,
        innings: first.innings,
        over: first.over,
        bowlerLabel: bowlers.join(" / "),
        runs: summary?.runs ?? list.reduce((sum, b) => sum + b.runs + b.extras, 0),
        wickets: summary?.wickets ?? list.filter((b) => b.isWicket).length,
        totalRunsAfter: summary?.totalRunsAfter ?? 0,
        totalWicketsAfter: summary?.totalWicketsAfter ?? 0,
        balls: list,
      });
    }

    return groups;
  }, [orderedBalls, balls, overSummariesByKey]);

  const orderedSummaries = useMemo(
    () => [...inningsSummaries].sort((a, b) => b.innings - a.innings),
    [inningsSummaries],
  );

  const getInningsTeam = (innings: number): string => {
    const found = scorecard?.innings.find((item) => item.innings === innings);
    if (found) {
      return found.battingTeam;
    }
    return innings === 1 ? teamA : teamB;
  };

  const emptyFilterMessage =
    filter === "WICKETS"
      ? `No wickets fallen yet in innings ${activeInnings}`
      : filter === "BOUNDARIES"
        ? "No boundaries hit yet in this match"
        : connectionStatus === "LIVE"
          ? "Waiting for the next delivery..."
          : "Connecting to the live match feed...";

  return (
    <section
      className={`flex min-w-0 flex-col bg-[#0B0E14] ${
        compactDesktop ? "min-h-0 flex-1" : "pb-20 lg:pb-0"
      }`}
      aria-label="Live ball-by-ball feed"
    >
      {showSummaries &&
        orderedSummaries.map((summary) => (
        <article
          key={`summary-${summary.innings}`}
          className="card-rise rounded-2xl border border-amber-500/20 bg-[#111722] p-4 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]"
        >
          <div className="mb-3 flex items-center justify-between border-b border-white/[0.06] pb-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-sm font-semibold text-[#F3F6FA]">
                Innings {summary.innings} Highlights
              </h2>
            </div>
            <span className="rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
              AI Summary
            </span>
          </div>
          <ul className="space-y-2 text-[14px] leading-relaxed text-slate-200">
            {summary.highlights.map((bullet, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="mt-0.5 font-mono text-xs font-medium tabular-nums text-amber-400">
                  0{idx + 1}
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}

      <div className={`flex flex-col overflow-hidden bg-[#0B0E14] ${compactDesktop ? "min-h-0 flex-1" : ""}`}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="shrink-0 font-mono text-[11px] font-semibold tracking-wider uppercase text-[#F3F6FA]">
              Ball-by-Ball Feed
            </h2>
            <span className="hidden font-mono text-[10px] tabular-nums text-zinc-400 sm:inline">
              {pluralize(filterCounts.fours, "four")} ·{" "}
              {pluralize(filterCounts.sixes, "six", "sixes")}
            </span>
          </div>

          <div className="relative flex min-w-0 items-center gap-2">
            <div
              className="slim-scroll flex items-center gap-1 overflow-x-auto pr-3 sm:pr-0"
              role="group"
              aria-label="Filter deliveries"
            >
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "BOUNDARIES", label: `Boundaries (${filterCounts.boundaries})` },
                  { id: "WICKETS", label: `Wickets (${filterCounts.wickets})` },
                ] as const
              ).map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(item.id)}
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition cursor-pointer ${
                      active
                        ? "border-white/40 bg-white text-[#060709]"
                        : "border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div
              className="pointer-events-none absolute top-0 right-0 bottom-0 w-4 bg-gradient-to-l from-[#0B0E14] to-transparent sm:hidden"
              aria-hidden="true"
            />

            <div className="hidden shrink-0 items-center gap-2 text-[11px] text-zinc-400 md:flex">
              <span className="font-mono tabular-nums">SEQ #{lastSeq}</span>
              <span className="text-white/20">·</span>
              <span className="font-mono tabular-nums">
                {pluralize(balls.length, "ball")}
              </span>
            </div>
          </div>
        </div>

        {orderedBalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <Activity className="h-5 w-5 text-zinc-400" />
            <p className="text-sm text-zinc-400">{emptyFilterMessage}</p>
          </div>
        ) : (
          <div className={`relative flex flex-col ${compactDesktop ? "min-h-0 flex-1" : ""}`}>
            <div
              ref={scrollRef}
              tabIndex={0}
              role="region"
              aria-label="Ball-by-ball updates"
              className={`slim-scroll focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/25 ${
                compactDesktop ? "min-h-0 flex-1 overflow-y-auto pb-4" : ""
              }`}
            >
              {overGroups.map((group) => {
                const isBigOver = group.runs >= 11;
                return (
                  <div key={group.key}>
                    <div
                      className={`sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-y border-white/[0.08] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold tracking-wider uppercase backdrop-blur-sm ${
                        isBigOver
                          ? "border-l-2 border-l-[#FFB020] bg-[#16130B]/95 text-amber-300"
                          : "bg-[#0B0E14]/95 text-zinc-300"
                      }`}
                    >
                      <span className="truncate">
                        OVER {group.over + 1} · {group.bowlerLabel}
                      </span>
                      <span className="shrink-0 tabular-nums text-zinc-200">
                        {pluralize(group.runs, "RUN", "RUNS")} ·{" "}
                        {pluralize(group.wickets, "WKT", "WKTS")} ·{" "}
                        {getInningsTeam(group.innings)} {group.totalRunsAfter}/
                        {group.totalWicketsAfter}
                      </span>
                    </div>

                    <div className="divide-y divide-white/[0.06]">
                      {group.balls.map((ball) => {
                        const tone = getBallTone(ball);
                        const cleanCommentary = stripOverPrefix(
                          ball.commentary ??
                            `${pluralize(ball.runs + ball.extras, "run")} scored.`,
                        );
                        const isSpokenRow = speakingSeq === ball.seq;
                        const rowAccentClass = isSpokenRow
                          ? "border-l-2 border-l-[#00E599] bg-[#00E599]/[0.06]"
                          : tone === "wicket"
                            ? "border-l-2 border-l-[#FF3B4E] bg-rose-500/[0.04]"
                            : tone === "boundary"
                              ? "border-l-2 border-l-[#FFB020] bg-amber-500/[0.03]"
                              : "border-l-2 border-l-transparent hover:bg-white/[0.02]";

                        return (
                          <div
                            key={ball.seq}
                            className={`grid grid-cols-[50px_1fr] gap-3 px-4 py-2.5 transition-colors ${rowAccentClass}`}
                          >
                            <div className="flex flex-col items-center gap-1 pt-0.5">
                              <span className="font-mono text-[11px] font-medium tabular-nums text-zinc-400">
                                {ball.over}.{ball.ballInOver}
                              </span>
                              <span
                                className={`inline-flex h-6 min-w-6 items-center justify-center px-1.5 font-mono text-[11px] font-bold tabular-nums ${getBallChipClasses(tone)}`}
                              >
                                {getBallChipLabel(ball)}
                              </span>
                            </div>

                            <div className="min-w-0">
                              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-medium text-zinc-400">
                                  <span className="text-zinc-200">{ball.bowler}</span>{" "}
                                  to{" "}
                                  <span className="text-zinc-200">{ball.batter}</span>
                                </p>
                                <span className="text-xs text-zinc-400">
                                  INN{" "}
                                  <span className="font-mono tabular-nums">
                                    {ball.innings}
                                  </span>{" "}
                                  ·{" "}
                                  <span className="font-mono tabular-nums">
                                    SEQ #{ball.seq}
                                  </span>
                                </span>
                              </div>

                              {ball.commentaryPending ? (
                                <div
                                  role="status"
                                  className="mt-1.5 h-4 w-4/5 rounded-md bg-white/[0.06] animate-pulse"
                                  aria-label="Updating commentary"
                                />
                              ) : (
                                <div className="flex items-start gap-2">
                                  <p className="min-w-0 flex-1 text-[14px] leading-relaxed text-zinc-200 transition-opacity duration-300">
                                    {cleanCommentary}
                                  </p>
                                  {isSpokenRow && (
                                    <span
                                      className="mt-1 inline-flex h-3.5 shrink-0 items-end gap-[2px]"
                                      aria-label="Speaking commentary"
                                    >
                                      <span className="eq-bar h-2.5 w-[2px] rounded-full bg-[#00E599]" />
                                      <span className="eq-bar eq-bar-2 h-3.5 w-[2px] rounded-full bg-[#00E599]" />
                                      <span className="eq-bar eq-bar-3 h-2 w-[2px] rounded-full bg-[#00E599]" />
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            {compactDesktop && (
              <div
                className="pointer-events-none absolute right-0 bottom-0 left-0 h-5 bg-gradient-to-t from-[#0B0E14] to-transparent"
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

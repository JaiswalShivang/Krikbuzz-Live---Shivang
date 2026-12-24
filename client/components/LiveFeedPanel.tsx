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
  const { balls, lastSeq, scorecard, teamA, teamB, inningsSummaries } = view;
  const connectionStatus = useMatchStore((state) => state.connectionStatus);

  useEffect(() => {
    if (jumpSignal > 0 && scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [jumpSignal]);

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
      const allInOver = balls
        .filter((b) => b.innings === first.innings && b.over === first.over)
        .sort((a, b) => a.seq - b.seq);
      const bowlers = Array.from(new Set(allInOver.map((b) => b.bowler)));
      const lastSeqInOver = allInOver.at(-1)?.seq ?? first.seq;
      const cumulativeBalls = balls.filter(
        (b) => b.innings === first.innings && b.seq <= lastSeqInOver,
      );
      const totalRunsAfter = cumulativeBalls.reduce(
        (sum, b) => sum + b.runs + b.extras,
        0,
      );
      const totalWicketsAfter = cumulativeBalls.filter((b) => b.isWicket).length;
      const overRuns = allInOver.reduce((sum, b) => sum + b.runs + b.extras, 0);
      const overWickets = allInOver.filter((b) => b.isWicket).length;

      groups.push({
        key,
        innings: first.innings,
        over: first.over,
        bowlerLabel: bowlers.join(" / "),
        runs: overRuns,
        wickets: overWickets,
        totalRunsAfter,
        totalWicketsAfter,
        balls: list,
      });
    }

    return groups;
  }, [orderedBalls, balls]);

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
      className={`flex min-w-0 flex-col bg-[#07080B] ${
        compactDesktop ? "min-h-0 flex-1" : "pb-20 lg:pb-0"
      }`}
      aria-label="Live ball-by-ball feed"
    >
      {showSummaries &&
        orderedSummaries.map((summary) => (
          <article
            key={`summary-${summary.innings}`}
            className="card-rise rounded-xl border border-[#F5B700]/25 bg-[#101218] p-4 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]"
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#F5B700]/16 text-[#F5B700]">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <h2 className="text-sm font-semibold text-[#F4F5F7]">
                  Innings {summary.innings} Highlights
                </h2>
              </div>
              <span className="rounded-full bg-[#171B24] px-2.5 py-0.5 text-[11px] font-medium text-[#9CA3AF]">
                AI Summary
              </span>
            </div>
            <ul className="space-y-2 text-[14px] leading-relaxed text-[#F4F5F7]">
              {summary.highlights.map((bullet, idx) => (
                <li key={idx} className="flex gap-2.5">
                  <span className="mt-0.5 font-mono text-xs font-medium tabular-nums text-[#F5B700]">
                    0{idx + 1}
                  </span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}

      <div
        className={`flex flex-col overflow-hidden bg-[#07080B] ${
          compactDesktop ? "min-h-0 flex-1" : ""
        }`}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101218] px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="shrink-0 font-mono text-[11px] font-semibold tracking-wider uppercase text-[#F4F5F7]">
              Ball-by-Ball Feed
            </h2>
            <span className="hidden font-mono text-[10px] tabular-nums text-[#9CA3AF] sm:inline">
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
                  {
                    id: "BOUNDARIES",
                    label: `Boundaries (${filterCounts.boundaries})`,
                  },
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
                    className={`shrink-0 rounded-[4px] border px-2.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition cursor-pointer ${
                      active
                        ? "border-[#F5B700] bg-[#F5B700] text-[#07080B]"
                        : "border-white/[0.1] bg-[#171B24] text-[#9CA3AF] hover:text-[#F4F5F7]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div
              className="pointer-events-none absolute top-0 right-0 bottom-0 w-4 bg-gradient-to-l from-[#101218] to-transparent sm:hidden"
              aria-hidden="true"
            />

            <div className="hidden shrink-0 items-center gap-2 text-[11px] text-[#9CA3AF] md:flex">
              <span className="font-mono tabular-nums">SEQ #{lastSeq}</span>
              <span className="text-white/20">·</span>
              <span className="font-mono tabular-nums">
                {pluralize(balls.length, "ball")}
              </span>
            </div>
          </div>
        </div>

        {orderedBalls.length === 0 ? (
          filter === "ALL" && balls.length === 0 ? (
            <div
              role="status"
              aria-label="Loading live deliveries"
              className="divide-y divide-white/[0.06]"
            >
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[50px_1fr] gap-3 px-4 py-2.5"
                >
                  <div className="flex flex-col items-center gap-1 pt-0.5">
                    <span className="h-3.5 w-7 rounded bg-white/[0.06] animate-pulse" />
                    <span className="h-6 w-6 rounded-md bg-white/[0.08] animate-pulse" />
                  </div>
                  <div className="space-y-2 py-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="h-3 w-36 rounded bg-white/[0.06] animate-pulse" />
                      <span className="h-3 w-20 rounded bg-white/[0.05] animate-pulse" />
                    </div>
                    <span className="block h-4 w-4/5 rounded bg-gradient-to-r from-white/[0.03] via-white/[0.09] to-white/[0.03] animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
              <Activity className="h-5 w-5 text-[#9AA7B8]" />
              <p className="text-sm text-[#9AA7B8]">{emptyFilterMessage}</p>
            </div>
          )
        ) : (
          <div
            className={`relative flex flex-col ${
              compactDesktop ? "min-h-0 flex-1" : ""
            }`}
          >
            <div
              ref={scrollRef}
              tabIndex={0}
              role="region"
              aria-label="Ball-by-ball updates"
              className={`slim-scroll focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/40 ${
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
                          ? "border-l-2 border-l-[#F5B700] bg-[#1A160B]/95 text-[#F5B700]"
                          : "bg-[#101218]/95 text-[#9CA3AF]"
                      }`}
                    >
                      <span className="truncate">
                        OVER {group.over + 1} · {group.bowlerLabel}
                      </span>
                      <span className="shrink-0 tabular-nums text-[#F4F5F7]">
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
                          ? "border-l-2 border-l-[#F5B700] bg-[#F5B700]/[0.07]"
                          : tone === "wicket"
                            ? "border-l-2 border-l-[#D91636] bg-[#D91636]/[0.08]"
                            : tone === "six"
                              ? "border-l-2 border-l-[#F5B700] bg-[#F5B700]/[0.05]"
                              : tone === "four"
                                ? "border-l-2 border-l-[#22D3EE] bg-[#22D3EE]/[0.04]"
                                : "border-l-2 border-l-transparent hover:bg-white/[0.02]";

                        return (
                          <div
                            key={ball.seq}
                            className={`grid grid-cols-[50px_1fr] gap-3 px-4 py-2.5 transition-colors ${rowAccentClass}`}
                          >
                            <div className="flex flex-col items-center gap-1 pt-0.5">
                              <span className="font-mono text-[11px] font-medium tabular-nums text-[#9AA7B8]">
                                {ball.over}.{ball.ballInOver}
                              </span>
                              <span
                                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-mono text-[11px] tabular-nums ${getBallChipClasses(tone)}`}
                              >
                                {getBallChipLabel(ball)}
                              </span>
                            </div>

                            <div className="min-w-0">
                              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-medium text-[#9AA7B8]">
                                  <span className="text-[#F5F7FA]">
                                    {ball.bowler}
                                  </span>{" "}
                                  to{" "}
                                  <span className="text-[#F5F7FA]">
                                    {ball.batter}
                                  </span>
                                </p>
                                <span className="text-xs text-[#9AA7B8]">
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
                                  <p className="min-w-0 flex-1 text-[14px] leading-relaxed text-[#F5F7FA] transition-opacity duration-300">
                                    {cleanCommentary}
                                  </p>
                                  {isSpokenRow && (
                                    <span
                                      role="img"
                                      className="mt-1 inline-flex h-3.5 shrink-0 items-end gap-[2px]"
                                      aria-label="Speaking commentary"
                                    >
                                      <span className="eq-bar h-2.5 w-[2px] rounded-full bg-[#F5B700]" />
                                      <span className="eq-bar eq-bar-2 h-3.5 w-[2px] rounded-full bg-[#F5B700]" />
                                      <span className="eq-bar eq-bar-3 h-2 w-[2px] rounded-full bg-[#F5B700]" />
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
                className="pointer-events-none absolute right-0 bottom-0 left-0 h-5 bg-gradient-to-t from-[#07080B] to-transparent"
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

"use client";

import { Fragment, useMemo } from "react";
import { Activity, Sparkles } from "lucide-react";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
  stripOverPrefix,
} from "@/lib/ballFormat";
import { getEndOfOverMap } from "@/lib/scorecardStats";
import { useMatchStore } from "@/store/useMatchStore";

interface LiveFeedPanelProps {
  readonly speakingSeq: number | null;
  readonly showSummaries?: boolean;
  readonly compactDesktop?: boolean;
}

export function LiveFeedPanel({
  speakingSeq,
  showSummaries = true,
  compactDesktop = false,
}: LiveFeedPanelProps) {
  const view = useActiveMatchView();
  const { balls, lastSeq, totalOvers, scorecard, teamA, teamB, inningsSummaries } = view;
  const connectionStatus = useMatchStore((state) => state.connectionStatus);

  const maxOvers = scorecard?.totalOvers ?? totalOvers;
  const orderedBalls = useMemo(
    () => [...balls].sort((a, b) => b.seq - a.seq),
    [balls],
  );
  const orderedSummaries = useMemo(
    () => [...inningsSummaries].sort((a, b) => b.innings - a.innings),
    [inningsSummaries],
  );
  const endOfOverMap = useMemo(
    () => getEndOfOverMap(balls, maxOvers),
    [balls, maxOvers],
  );

  const getInningsTeam = (innings: number): string => {
    const found = scorecard?.innings.find((item) => item.innings === innings);
    if (found) {
      return found.battingTeam;
    }
    return innings === 1 ? teamA : teamB;
  };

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
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2">
          <h2 className="font-mono text-[11px] font-semibold tracking-wider uppercase text-[#F3F6FA]">
            Ball-by-Ball Feed
          </h2>
          <div className="flex items-center gap-2 text-[11px] text-zinc-400">
            <span className="font-mono tabular-nums">SEQ #{lastSeq}</span>
            <span className="text-white/20">·</span>
            <span>
              <span className="font-mono tabular-nums">
                {orderedBalls.length}
              </span>{" "}
              {orderedBalls.length === 1 ? "ball" : "balls"}
            </span>
          </div>
        </div>

        {orderedBalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <Activity className="h-5 w-5 text-zinc-400" />
            <p className="text-sm text-zinc-400">
              {connectionStatus === "LIVE"
                ? "Waiting for the next delivery..."
                : "Connecting to the live match feed..."}
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Ball-by-ball updates"
            className={`slim-scroll divide-y divide-white/[0.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/25 ${
              compactDesktop
                ? "min-h-0 flex-1 overflow-y-auto"
                : ""
            }`}
          >
            {orderedBalls.map((ball) => {
              const tone = getBallTone(ball);
              const cleanCommentary = stripOverPrefix(
                ball.commentary ??
                  `${ball.runs + ball.extras} run${ball.runs + ball.extras === 1 ? "" : "s"} scored.`,
              );
              const isSpokenRow = speakingSeq === ball.seq;
              const overEnd = endOfOverMap.get(ball.seq);

              const rowAccentClass = isSpokenRow
                ? "border-l-2 border-l-[#00E599] bg-[#00E599]/[0.06]"
                : tone === "wicket"
                  ? "border-l-2 border-l-[#FF3B4E] bg-rose-500/[0.04]"
                  : tone === "boundary"
                    ? "border-l-2 border-l-[#FFB020] bg-amber-500/[0.03]"
                    : "border-l-2 border-l-transparent hover:bg-white/[0.02]";

              return (
                <Fragment key={ball.seq}>
                  {overEnd && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px] font-semibold tracking-wider uppercase ${
                        overEnd.runs >= 11
                          ? "border-l-2 border-l-[#FFB020] bg-amber-500/[0.07] text-amber-300"
                          : "bg-white/[0.03] text-slate-300"
                      }`}
                    >
                      <span>
                        END OF OVER{" "}
                        <span className="font-mono tabular-nums">
                          {overEnd.over + 1}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {overEnd.runs} RUNS · {overEnd.wickets} WKT ·{" "}
                        {getInningsTeam(overEnd.innings)}{" "}
                        {overEnd.totalRunsAfter}/{overEnd.totalWicketsAfter}
                      </span>
                    </div>
                  )}

                  <div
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
                        <p className="text-xs font-medium text-slate-400">
                          <span className="text-slate-200">{ball.bowler}</span>{" "}
                          to{" "}
                          <span className="text-slate-200">{ball.batter}</span>
                        </p>
                        <span className="text-xs text-slate-400">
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
                          <p className="min-w-0 flex-1 text-[14px] leading-relaxed text-slate-200 transition-opacity duration-300">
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
                </Fragment>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

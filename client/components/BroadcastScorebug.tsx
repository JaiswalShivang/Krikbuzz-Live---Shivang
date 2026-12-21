"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { RollingNumber } from "@/components/RollingNumber";
import { ScorecardDrawer } from "@/components/ScorecardDrawer";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
  getTeamBadgeClasses,
} from "@/lib/ballFormat";
import { useMatchStore } from "@/store/useMatchStore";

function getChipBorderClass(tone: ReturnType<typeof getBallTone>): string {
  if (tone === "wicket") {
    return "border border-[#FF3B4E]/35";
  }
  if (tone === "boundary") {
    return "border border-[#FFB020]/35";
  }
  return "border border-white/[0.06]";
}

function getChaseBarColor(battingTeam: string): string {
  const upper = battingTeam.toUpperCase();
  if (upper === "IND") {
    return "#3B82F6";
  }
  if (upper === "AUS") {
    return "#FFB020";
  }
  return "#00E599";
}

export function BroadcastScorebug() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const teamA = useMatchStore((state) => state.teamA);
  const teamB = useMatchStore((state) => state.teamB);
  const totalOvers = useMatchStore((state) => state.totalOvers);
  const scorecard = useMatchStore((state) => state.scorecard);
  const balls = useMatchStore((state) => state.balls);
  const eventFlash = useMatchStore((state) => state.eventFlash);
  const eventFlashKey = useMatchStore((state) => state.eventFlashKey);

  const battingTeam = scorecard?.battingTeam ?? teamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? teamB;
  const lastSixBalls = balls.slice(-6);
  const firstInnings = scorecard?.innings.find((inn) => inn.innings === 1);

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const target = scorecard?.target ?? null;
  const showChaseBar =
    scorecard?.currentInnings === 2 && target !== null && target > 0;
  const chasePercent = showChaseBar
    ? Math.min(100, Math.max(0, (runs / target) * 100))
    : 0;

  const flashClass =
    eventFlash === "WICKET"
      ? "flash-wicket"
      : eventFlash === "BOUNDARY"
        ? "flash-boundary"
        : "";

  return (
    <section
      aria-label="Match scorecard"
      className="relative w-full overflow-hidden rounded-xl border border-white/[0.07] bg-[#11161F] px-4 py-3.5 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] sm:px-5"
    >
      {eventFlash && (
        <div
          key={eventFlashKey}
          className={`pointer-events-none absolute top-0 right-0 left-0 h-[2px] ${flashClass}`}
          aria-hidden="true"
        />
      )}

      <div className="flex items-center justify-between gap-3">
        <div
          className="flex min-w-0 items-center gap-3 sm:gap-4"
          aria-live="polite"
          aria-atomic="true"
        >
          <span
            className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold tracking-wide sm:inline-flex ${getTeamBadgeClasses(battingTeam)}`}
          >
            {battingTeam.slice(0, 3)}
          </span>

          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <div className="flex shrink-0 items-baseline gap-1.5">
              <span className="font-display text-2xl font-bold leading-none tracking-tight text-[#F3F6FA]">
                {battingTeam}
              </span>
              <span className="text-xs font-medium text-slate-400">
                vs {bowlingTeam}
              </span>
            </div>

            <div className="flex shrink-0 items-baseline gap-2">
              <span className="inline-flex items-baseline font-display text-4xl font-bold leading-none tracking-tight text-[#F3F6FA] tabular-nums sm:text-[44px]">
                <RollingNumber value={runs} />
                <span className="mx-0.5 text-slate-500">/</span>
                <RollingNumber value={wickets} />
              </span>
              <span className="whitespace-nowrap font-mono text-xs tabular-nums text-slate-400 sm:text-sm">
                ({scorecard?.overs ?? "0.0"} /{" "}
                {(scorecard?.totalOvers ?? totalOvers).toFixed(1)} ov)
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {firstInnings?.isCompleted && scorecard?.currentInnings === 2 && (
            <span className="hidden rounded-full bg-white/[0.04] px-2.5 py-1 text-xs text-slate-400 md:inline-flex md:items-center md:gap-1">
              <span>{firstInnings.battingTeam}</span>
              <span className="font-mono tabular-nums text-slate-300">
                {firstInnings.runs}/{firstInnings.wickets}
              </span>
            </span>
          )}

          {target !== null && !scorecard?.resultText && (
            <span className="hidden rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-medium text-amber-300 lg:inline-flex lg:items-center lg:gap-1">
              <span>Need</span>
              <span className="font-mono tabular-nums">
                {scorecard?.requiredRuns}
              </span>
              <span>off</span>
              <span className="font-mono tabular-nums">
                {scorecard?.ballsRemaining}
              </span>
            </span>
          )}

          {scorecard?.resultText && (
            <span className="hidden rounded-full bg-[#00E599]/12 px-3 py-1 text-xs font-semibold text-[#00E599] sm:inline-flex">
              {scorecard.resultText}
            </span>
          )}

          <div className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.06] bg-white/[0.04] px-3 py-1.5 text-xs">
            <span className="font-medium text-slate-400">CRR</span>
            <span className="font-mono font-semibold tabular-nums text-[#F3F6FA]">
              {(scorecard?.runRate ?? 0).toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {showChaseBar && (
        <div className="mt-2.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">
              {scorecard?.resultText
                ? scorecard.resultText
                : `Need ${scorecard?.requiredRuns ?? 0} off ${scorecard?.ballsRemaining ?? 0}`}
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {runs}/{target}
            </span>
          </div>
          <div
            className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]"
            role="progressbar"
            aria-valuenow={runs}
            aria-valuemin={0}
            aria-valuemax={target}
            aria-label="Run chase progress"
          >
            <div
              className="h-full rounded-full transition-[width] duration-500 ease-out"
              style={{
                width: `${chasePercent}%`,
                backgroundColor: getChaseBarColor(battingTeam),
              }}
            />
          </div>
        </div>
      )}

      {!showChaseBar &&
        (scorecard?.resultText ||
          (target !== null && target !== undefined)) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">
            {firstInnings?.isCompleted && scorecard?.currentInnings === 2 && (
              <span className="rounded-full bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-slate-400">
                {firstInnings.battingTeam}{" "}
                <span className="font-mono tabular-nums text-slate-300">
                  {firstInnings.runs}/{firstInnings.wickets}
                </span>
              </span>
            )}
            {target !== null && !scorecard?.resultText && (
              <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                Need{" "}
                <span className="font-mono tabular-nums">
                  {scorecard?.requiredRuns}
                </span>{" "}
                off{" "}
                <span className="font-mono tabular-nums">
                  {scorecard?.ballsRemaining}
                </span>
              </span>
            )}
            {scorecard?.resultText && (
              <span className="rounded-full bg-[#00E599]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#00E599] sm:hidden">
                {scorecard.resultText}
              </span>
            )}
          </div>
        )}

      <div className="mt-3 flex flex-col gap-2 border-t border-white/[0.06] pt-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
          <span>
            Striker:{" "}
            <strong className="font-medium text-slate-100">
              {scorecard?.currentBatter ?? "Waiting"}
            </strong>
          </span>
          <span className="text-white/15">·</span>
          <span>
            Bowler:{" "}
            <strong className="font-medium text-slate-100">
              {scorecard?.currentBowler ?? "Waiting"}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <div className="flex shrink-0 items-center gap-1.5">
            {lastSixBalls.length === 0 ? (
              <span className="text-xs text-slate-500">No balls yet</span>
            ) : (
              lastSixBalls.map((ball) => {
                const tone = getBallTone(ball);
                return (
                  <span
                    key={ball.seq}
                    title={`Over ${ball.over}.${ball.ballInOver} · SEQ #${ball.seq}`}
                    className={`ball-pop-in inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-semibold tabular-nums ${getBallChipClasses(tone)} ${getChipBorderClass(tone)}`}
                  >
                    {getBallChipLabel(ball)}
                  </span>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            aria-label="Toggle full scorecard"
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              drawerOpen
                ? "border-[#00E599]/35 bg-[#00E599]/10 text-[#00E599]"
                : "border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <span>Scorecard</span>
            {drawerOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      <ScorecardDrawer open={drawerOpen} />
    </section>
  );
}

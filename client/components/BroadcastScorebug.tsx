"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { RollingNumber } from "@/components/RollingNumber";
import { ScorecardDrawer } from "@/components/ScorecardDrawer";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
} from "@/lib/ballFormat";
import {
  computeRequiredRunRate,
  deriveBowlerFigures,
  deriveStrikerFigure,
} from "@/lib/scorecardStats";
import { useMatchStore } from "@/store/useMatchStore";

function getChipBorderClass(tone: ReturnType<typeof getBallTone>): string {
  if (tone === "wicket") {
    return "border border-[#FF3B4E]/45";
  }
  if (tone === "boundary") {
    return "border border-[#FFB020]/45";
  }
  return "border border-white/[0.08]";
}

function getTeamRingClasses(team: string): string {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return "border-[#3B82F6]/60 bg-[#1D4ED8]/20 text-[#93C5FD]";
  }
  if (upper === "AUS") {
    return "border-[#FBBF24]/60 bg-amber-500/18 text-[#FDE68A]";
  }
  return "border-white/20 bg-white/10 text-slate-200";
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

  const activeInnings = scorecard?.currentInnings ?? 1;
  const battingTeam = scorecard?.battingTeam ?? teamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? teamB;
  const lastSixBalls = balls.slice(-6);
  const firstInnings = scorecard?.innings.find((inn) => inn.innings === 1);

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const target = scorecard?.target ?? null;
  const requiredRuns = scorecard?.requiredRuns ?? null;
  const ballsRemaining = scorecard?.ballsRemaining ?? 0;
  const runRate = scorecard?.runRate ?? 0;
  const showChaseBar = activeInnings === 2 && target !== null && target > 0;
  const chasePercent = showChaseBar
    ? Math.min(100, Math.max(0, (runs / target) * 100))
    : 0;
  const requiredRunRate = computeRequiredRunRate(requiredRuns, ballsRemaining);

  const strikerFigure = useMemo(
    () =>
      deriveStrikerFigure(
        balls,
        activeInnings,
        scorecard?.currentBatter ?? null,
      ),
    [balls, activeInnings, scorecard?.currentBatter],
  );

  const bowlerFigures = useMemo(
    () =>
      deriveBowlerFigures(
        balls,
        activeInnings,
        scorecard?.currentBowler ?? null,
      ),
    [balls, activeInnings, scorecard?.currentBowler],
  );

  const flashClass =
    eventFlash === "WICKET"
      ? "flash-wicket"
      : eventFlash === "BOUNDARY"
        ? "flash-boundary"
        : "";

  return (
    <section
      aria-label="Match scorecard"
      className="relative w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111722] p-3 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] sm:p-4"
    >
      {eventFlash && (
        <div
          key={eventFlashKey}
          className={`pointer-events-none absolute top-0 right-0 left-0 h-[2px] ${flashClass}`}
          aria-hidden="true"
        />
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex min-w-0 items-center gap-2.5 sm:gap-3.5"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border-2 font-display text-xs font-extrabold tracking-wide sm:h-11 sm:w-11 sm:text-sm ${getTeamRingClasses(battingTeam)}`}
            >
              {battingTeam.slice(0, 3)}
            </span>
            <span className="text-[10px] font-semibold uppercase text-slate-500">
              vs
            </span>
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border font-display text-[11px] font-bold tracking-wide opacity-80 sm:h-9 sm:w-9 sm:text-xs ${getTeamRingClasses(bowlingTeam)}`}
            >
              {bowlingTeam.slice(0, 3)}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="font-display text-2xl font-extrabold leading-none tracking-tight text-[#F3F6FA] sm:text-3xl">
                {battingTeam}
              </span>
              <span className="inline-flex items-baseline font-display text-3xl font-extrabold leading-none tracking-tight text-[#FBBF24] tabular-nums sm:text-[42px]">
                <RollingNumber value={runs} />
                <span className="mx-0.5 text-amber-500/50">/</span>
                <RollingNumber value={wickets} />
              </span>
              <span className="whitespace-nowrap font-mono text-xs tabular-nums text-slate-400 sm:text-sm">
                ({scorecard?.overs ?? "0.0"} /{" "}
                {(scorecard?.totalOvers ?? totalOvers).toFixed(1)} ov)
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 sm:text-xs">
              {firstInnings?.isCompleted && activeInnings === 2 ? (
                <>
                  <span>
                    {firstInnings.battingTeam}{" "}
                    <span className="font-mono tabular-nums text-slate-200">
                      {firstInnings.runs}/{firstInnings.wickets}
                    </span>{" "}
                    <span className="font-mono tabular-nums text-slate-500">
                      ({firstInnings.overs} ov)
                    </span>
                  </span>
                  {target !== null && (
                    <>
                      <span className="text-white/15">·</span>
                      <span className="font-medium text-slate-300">
                        TARGET{" "}
                        <span className="font-mono tabular-nums text-[#F3F6FA]">
                          {target}
                        </span>
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span>
                  1st Innings ·{" "}
                  <span className="font-mono tabular-nums text-slate-300">
                    {scorecard?.totalOvers ?? totalOvers}
                  </span>{" "}
                  over contest
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col gap-1.5 lg:w-auto lg:min-w-[340px] lg:items-end">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-wide uppercase lg:justify-end sm:text-xs">
            {scorecard?.resultText ? (
              <span className="rounded-full bg-[#00E599]/14 px-2.5 py-0.5 text-[#00E599]">
                {scorecard.resultText}
              </span>
            ) : showChaseBar && requiredRuns !== null ? (
              <span className="text-amber-300">
                NEED{" "}
                <span className="font-mono tabular-nums">{requiredRuns}</span>{" "}
                RUNS OFF{" "}
                <span className="font-mono tabular-nums">{ballsRemaining}</span>{" "}
                BALLS
              </span>
            ) : (
              <span className="text-slate-400">
                INNINGS <span className="font-mono tabular-nums">{activeInnings}</span> LIVE
              </span>
            )}

            {requiredRunRate !== null && !scorecard?.resultText && (
              <>
                <span className="text-white/20">·</span>
                <span className="text-slate-400">
                  RRR{" "}
                  <span className="font-mono tabular-nums text-[#F3F6FA]">
                    {requiredRunRate.toFixed(2)}
                  </span>
                </span>
              </>
            )}

            <span className="text-white/20">·</span>
            <span className="text-slate-400">
              CRR{" "}
              <span className="font-mono tabular-nums text-[#00E599]">
                {runRate.toFixed(2)}
              </span>
            </span>
          </div>

          {showChaseBar && (
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08] lg:max-w-[360px]"
              role="progressbar"
              aria-valuenow={runs}
              aria-valuemin={0}
              aria-valuemax={target}
              aria-label="Run chase progress"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-[width] duration-500 ease-out"
                style={{ width: `${chasePercent}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
          <span>
            Striker:{" "}
            <strong className="font-semibold text-slate-100">
              {scorecard?.currentBatter ?? "Waiting"}
            </strong>
            {strikerFigure && (
              <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#FBBF24]">
                {strikerFigure.label}
              </span>
            )}
          </span>
          <span className="text-white/15">·</span>
          <span>
            Bowler:{" "}
            <strong className="font-semibold text-slate-100">
              {scorecard?.currentBowler ?? "Waiting"}
            </strong>
            {bowlerFigures && (
              <span className="ml-1.5 font-mono text-[11px] tabular-nums text-slate-300">
                {bowlerFigures.label}
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex shrink-0 items-center gap-1">
            {lastSixBalls.length === 0 ? (
              <span className="text-xs text-slate-500">No balls yet</span>
            ) : (
              lastSixBalls.map((ball) => {
                const tone = getBallTone(ball);
                return (
                  <span
                    key={ball.seq}
                    title={`Over ${ball.over}.${ball.ballInOver} · SEQ #${ball.seq}`}
                    className={`ball-pop-in inline-flex h-[26px] min-w-[26px] items-center justify-center rounded-md px-1 font-mono text-[11px] font-bold tabular-nums ${getBallChipClasses(tone)} ${getChipBorderClass(tone)}`}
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
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
              drawerOpen
                ? "border-[#00E599]/40 bg-[#00E599]/12 text-[#00E599]"
                : "border-white/[0.1] bg-white/[0.04] text-slate-200 hover:bg-white/[0.09] hover:text-white"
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

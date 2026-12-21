"use client";

import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
  getTeamBadgeClasses,
} from "@/lib/ballFormat";
import { useMatchStore } from "@/store/useMatchStore";

export function BroadcastScorebug() {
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
              <span className="font-display text-4xl font-bold leading-none tracking-tight text-[#F3F6FA] tabular-nums sm:text-[44px]">
                {scorecard ? `${scorecard.runs}/${scorecard.wickets}` : "0/0"}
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

          {scorecard?.target !== null &&
            scorecard?.target !== undefined &&
            !scorecard.resultText && (
              <span className="hidden rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-medium text-amber-300 lg:inline-flex lg:items-center lg:gap-1">
                <span>Need</span>
                <span className="font-mono tabular-nums">
                  {scorecard.requiredRuns}
                </span>
                <span>off</span>
                <span className="font-mono tabular-nums">
                  {scorecard.ballsRemaining}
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

      {(scorecard?.resultText ||
        (scorecard?.target !== null && scorecard?.target !== undefined)) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">
          {firstInnings?.isCompleted && scorecard?.currentInnings === 2 && (
            <span className="rounded-full bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-slate-400">
              {firstInnings.battingTeam}{" "}
              <span className="font-mono tabular-nums text-slate-300">
                {firstInnings.runs}/{firstInnings.wickets}
              </span>
            </span>
          )}
          {scorecard?.target !== null &&
            scorecard?.target !== undefined &&
            !scorecard.resultText && (
              <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                Need{" "}
                <span className="font-mono tabular-nums">
                  {scorecard.requiredRuns}
                </span>{" "}
                off{" "}
                <span className="font-mono tabular-nums">
                  {scorecard.ballsRemaining}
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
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
                  className={`inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-semibold tabular-nums ${getBallChipClasses(tone)}`}
                >
                  {getBallChipLabel(ball)}
                </span>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

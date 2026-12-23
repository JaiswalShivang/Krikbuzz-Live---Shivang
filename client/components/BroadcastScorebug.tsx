"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { RollingNumber } from "@/components/RollingNumber";
import { ScorecardDrawer } from "@/components/ScorecardDrawer";
import { TeamCrest } from "@/components/TeamCrest";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  getBallChipLabel,
  getBallTone,
} from "@/lib/ballFormat";
import {
  deriveBowlerFigures,
  deriveStrikerFigure,
} from "@/lib/scorecardStats";
import { computeWinProbability } from "@/lib/winProbability";

function getOverSquareClass(tone: ReturnType<typeof getBallTone>): string {
  switch (tone) {
    case "boundary":
      return "bg-[#F5B800] text-[#060709] font-extrabold border border-[#FBBF24]";
    case "wicket":
      return "bg-[#E11D48] text-white font-extrabold border border-[#FB7185]/60";
    case "extra":
      return "bg-sky-500/20 text-sky-200 border border-sky-400/40 font-bold";
    case "dot":
      return "bg-white/[0.04] text-zinc-400 border border-white/[0.1] font-semibold";
    default:
      return "bg-white/[0.09] text-white border border-white/[0.22] font-bold";
  }
}

function getTeamBarColor(team: string): string {
  return team.toUpperCase() === "IND" ? "#2563EB" : "#EAB308";
}

function getTeamTextColor(team: string): string {
  return team.toUpperCase() === "IND" ? "text-[#60A5FA]" : "text-[#FBBF24]";
}

export function BroadcastScorebug() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const view = useActiveMatchView();

  const { scorecard, balls, meta } = view;
  const activeInnings = scorecard?.currentInnings ?? 1;
  const battingTeam = scorecard?.battingTeam ?? view.teamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? view.teamB;
  const firstInnings = scorecard?.innings.find((inn) => inn.innings === 1);

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const target = scorecard?.target ?? null;
  const totalOvers = scorecard?.totalOvers ?? view.totalOvers;

  const currentOverStrip = useMemo(() => {
    const innBalls = balls.filter((b) => b.innings === activeInnings);
    const legalInInnings = innBalls.filter((b) => b.isLegal).length;
    const currentOver = Math.min(
      Math.max(0, totalOvers - 1),
      Math.floor(legalInInnings / 6),
    );
    const overBalls = innBalls.filter((b) => b.over === currentOver);
    const legalInOver = overBalls.filter((b) => b.isLegal).length;
    const emptySlots = Math.max(0, 6 - legalInOver);
    return { overBalls, emptySlots };
  }, [balls, activeInnings, totalOvers]);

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

  const winProb = useMemo(
    () => computeWinProbability(scorecard, view.teamA, view.teamB, view.totalOvers),
    [scorecard, view.teamA, view.teamB, view.totalOvers],
  );

  const isIndBatting = battingTeam.toUpperCase() === "IND";
  const heroLighting = isIndBatting
    ? "radial-gradient(ellipse 42% 110% at 0% 50%, rgba(0,102,255,0.14) 0%, rgba(7,9,13,0) 75%)"
    : "radial-gradient(ellipse 42% 110% at 0% 50%, rgba(245,184,0,0.12) 0%, rgba(7,9,13,0) 75%)";

  const strikerSr =
    strikerFigure && strikerFigure.balls > 0
      ? Math.round((strikerFigure.runs / strikerFigure.balls) * 100)
      : 0;

  const centerStatusText =
    activeInnings === 2 && winProb.runsNeeded !== null
      ? `NEED ${winProb.runsNeeded} OFF ${winProb.ballsRemaining}`
      : `INNINGS ${activeInnings} · ${winProb.ballsRemaining} BALLS LEFT`;

  return (
    <section
      aria-label="Match scorecard"
      className="relative w-full border-b border-white/[0.08] bg-[#07090D]"
      style={{ backgroundImage: heroLighting }}
    >
      <div className="space-y-2.5 px-3 py-2.5 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex min-w-0 items-center gap-2"
            aria-live="polite"
            aria-atomic="true"
          >
            <TeamCrest team={battingTeam} size="sm" />
            <div className="flex h-[40px] min-w-0 items-center gap-1.5 overflow-hidden">
              <span className="font-display text-xl font-extrabold leading-none tracking-tight text-white">
                {battingTeam}
              </span>
              <span className="inline-flex h-[32px] items-center overflow-hidden font-display text-3xl font-extrabold leading-none tracking-tight text-white tabular-nums">
                <RollingNumber value={runs} />
                <span className="mx-0.5 leading-none text-zinc-400">/</span>
                <RollingNumber value={wickets} />
              </span>
              <span className="whitespace-nowrap rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300">
                {scorecard?.overs ?? "0.0"}/{totalOvers.toFixed(1)}
              </span>
            </div>
          </div>

          <span className="shrink-0 font-mono text-[10px] font-semibold tracking-wider uppercase tabular-nums text-[#FBBF24]">
            {activeInnings === 2 && winProb.runsNeeded !== null
              ? `${winProb.runsNeeded} off ${winProb.ballsRemaining}`
              : `CRR ${(scorecard?.runRate ?? 0).toFixed(2)}`}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] font-bold tabular-nums">
            <span className={getTeamTextColor(winProb.battingTeam)}>
              {winProb.battingTeam} {winProb.battingPct}%
            </span>
            <span className="text-zinc-400">{centerStatusText}</span>
            <span className={getTeamTextColor(winProb.bowlingTeam)}>
              {winProb.bowlingPct}% {winProb.bowlingTeam}
            </span>
          </div>
          <div
            className="relative h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: getTeamBarColor(winProb.bowlingTeam) }}
            role="progressbar"
            aria-valuenow={winProb.battingPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${winProb.battingTeam} win probability ${winProb.battingPct}%`}
          >
            <div
              className="h-full w-full origin-left transition-transform duration-500 ease-out will-change-transform"
              style={{
                transform: `scaleX(${winProb.battingPct / 100})`,
                backgroundColor: getTeamBarColor(winProb.battingTeam),
              }}
            />
            <div
              className="pointer-events-none absolute inset-0 transition-transform duration-500 ease-out will-change-transform"
              style={{ transform: `translate3d(${winProb.battingPct}%, 0, 0)` }}
              aria-hidden="true"
            >
              <span className="block h-full w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_#FFFFFF]" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 truncate text-[11px] text-zinc-400">
            <strong className="font-semibold text-zinc-100">
              {scorecard?.currentBatter ?? "Waiting"}
            </strong>
            {strikerFigure && (
              <span className="ml-1 font-mono tabular-nums text-white">
                {strikerFigure.runs}* ({strikerFigure.balls})
              </span>
            )}
            <span className="mx-1.5 text-white/20">·</span>
            <strong className="font-semibold text-zinc-100">
              {scorecard?.currentBowler ?? "Waiting"}
            </strong>
            {bowlerFigures && (
              <span className="ml-1 font-mono tabular-nums text-zinc-300">
                {bowlerFigures.wickets}-{bowlerFigures.runs}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {currentOverStrip.overBalls.map((ball) => {
              const tone = getBallTone(ball);
              return (
                <span
                  key={`m-${meta.id}-${ball.seq}`}
                  className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded px-1 font-mono text-[10px] tabular-nums ${getOverSquareClass(tone)}`}
                >
                  {getBallChipLabel(ball)}
                </span>
              );
            })}
            {Array.from({ length: currentOverStrip.emptySlots }, (_, idx) => (
              <span
                key={`m-empty-${idx}`}
                aria-hidden="true"
                className="inline-flex h-[22px] w-[22px] items-center justify-center rounded border border-dashed border-white/[0.12] bg-white/[0.02]"
              />
            ))}
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-label="Toggle full scorecard"
              className="ml-1 inline-flex h-[24px] items-center gap-0.5 rounded border border-white/[0.15] bg-[#0B0E14] px-1.5 text-[10px] font-semibold text-zinc-200 cursor-pointer"
            >
              <span>Card</span>
              {drawerOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="hidden lg:grid lg:min-h-[108px] lg:grid-cols-12 lg:items-center">
        <div
          className="col-span-4 min-w-0 px-5 py-3"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex items-center gap-3">
            <TeamCrest team={battingTeam} size="md" />
            <div className="min-w-0">
              <div className="flex h-[52px] items-center gap-2.5 overflow-hidden">
                <span className="font-display text-3xl font-extrabold leading-none tracking-tight text-white">
                  {battingTeam}
                </span>
                <span className="inline-flex h-[48px] items-center overflow-hidden font-display text-[48px] font-extrabold leading-none tracking-tight text-white tabular-nums">
                  <RollingNumber value={runs} />
                  <span className="mx-0.5 leading-none text-zinc-500">/</span>
                  <RollingNumber value={wickets} />
                </span>
                <span className="whitespace-nowrap rounded border border-white/[0.1] bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-200">
                  ({scorecard?.overs ?? "0.0"} / {totalOvers.toFixed(1)} OV)
                </span>
              </div>

              <div className="mt-1.5 truncate font-mono text-[11px] font-medium tracking-wider uppercase text-zinc-400">
                {firstInnings?.isCompleted && activeInnings === 2
                  ? `TARGET ${target ?? 0} · ${firstInnings.battingTeam} ${firstInnings.runs}/${firstInnings.wickets} (${firstInnings.overs} OV)`
                  : `1ST INNINGS · VS ${bowlingTeam} · PROJECTED ${winProb.projectedScore}`}
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-4 flex flex-col justify-center gap-2 border-x border-white/[0.08] px-5 py-3">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-bold tracking-wide uppercase tabular-nums">
            <span className={getTeamTextColor(winProb.battingTeam)}>
              {winProb.battingTeam} {winProb.battingPct}%
            </span>
            <span className="rounded bg-white/[0.05] px-2 py-0.5 text-[10px] text-[#FBBF24]">
              {centerStatusText}
            </span>
            <span className={getTeamTextColor(winProb.bowlingTeam)}>
              {winProb.bowlingPct}% {winProb.bowlingTeam}
            </span>
          </div>

          <div
            className="relative h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: getTeamBarColor(winProb.bowlingTeam) }}
            role="progressbar"
            aria-valuenow={winProb.battingPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${winProb.battingTeam} win probability ${winProb.battingPct}%`}
          >
            <div
              className="h-full w-full origin-left transition-transform duration-500 ease-out will-change-transform"
              style={{
                transform: `scaleX(${winProb.battingPct / 100})`,
                backgroundColor: getTeamBarColor(winProb.battingTeam),
              }}
            />
            <div
              className="pointer-events-none absolute inset-0 transition-transform duration-500 ease-out will-change-transform"
              style={{ transform: `translate3d(${winProb.battingPct}%, 0, 0)` }}
              aria-hidden="true"
            >
              <span className="block h-full w-[2.5px] -translate-x-1/2 bg-white shadow-[0_0_10px_rgba(255,255,255,0.95)]" />
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 font-mono text-[10.5px] font-semibold tracking-wider uppercase tabular-nums text-zinc-400">
            <span>
              CRR{" "}
              <strong className="text-zinc-100">
                {(scorecard?.runRate ?? 0).toFixed(2)}
              </strong>
            </span>
            <span className="text-white/20">·</span>
            {activeInnings === 2 && winProb.requiredRate !== null ? (
              <span>
                RRR{" "}
                <strong className="text-[#FBBF24]">
                  {winProb.requiredRate.toFixed(2)}
                </strong>
              </span>
            ) : (
              <>
                <span>
                  PROJ{" "}
                  <strong className="text-zinc-100">
                    {winProb.projectedScore}
                  </strong>
                </span>
                <span className="text-white/20">·</span>
                <span>
                  PAR{" "}
                  <strong className="text-zinc-300">{winProb.parScore}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="col-span-4 flex flex-col justify-between gap-2.5 px-5 py-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex min-w-0 items-center justify-between gap-1.5 rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#00E599]" />
                <span className="truncate text-[11px] font-semibold text-zinc-200">
                  {scorecard?.currentBatter ?? "Waiting"}
                </span>
              </div>
              {strikerFigure && (
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                  <strong className="font-bold text-white">
                    {strikerFigure.runs}*
                  </strong>{" "}
                  ({strikerFigure.balls}){" "}
                  <span className="text-[10px]">SR {strikerSr}</span>
                </span>
              )}
            </div>

            <div className="flex min-w-0 items-center justify-between gap-1.5 rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5B800]" />
                <span className="truncate text-[11px] font-semibold text-zinc-200">
                  {scorecard?.currentBowler ?? "Waiting"}
                </span>
              </div>
              {bowlerFigures && (
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                  <strong className="font-bold text-white">
                    {bowlerFigures.wickets}-{bowlerFigures.runs}
                  </strong>{" "}
                  ({bowlerFigures.overs})
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="mr-0.5 whitespace-nowrap font-mono text-[9.5px] font-semibold tracking-wider uppercase text-zinc-400">
                This Over
              </span>
              {currentOverStrip.overBalls.map((ball) => {
                const tone = getBallTone(ball);
                return (
                  <span
                    key={`${meta.id}-${ball.seq}`}
                    title={`Over ${ball.over}.${ball.ballInOver} · SEQ #${ball.seq}`}
                    className={`ball-pop-in inline-flex h-[26px] min-w-[26px] items-center justify-center rounded px-1 font-mono text-[11px] tabular-nums ${getOverSquareClass(tone)}`}
                  >
                    {getBallChipLabel(ball)}
                  </span>
                );
              })}
              {Array.from({ length: currentOverStrip.emptySlots }, (_, idx) => (
                <span
                  key={`empty-${idx}`}
                  aria-hidden="true"
                  className="inline-flex h-[26px] w-[26px] items-center justify-center rounded border border-dashed border-white/[0.12] bg-white/[0.02]"
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-label="Toggle full scorecard"
              className={`inline-flex shrink-0 items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                drawerOpen
                  ? "border-[#00E599]/50 bg-[#00E599]/12 text-[#00E599]"
                  : "border-white/[0.14] bg-[#0B0E14] text-zinc-200 hover:bg-white/[0.08] hover:text-white"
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
      </div>

      <div className="px-3 pb-2 lg:px-5 lg:pb-0">
        <ScorecardDrawer open={drawerOpen} />
      </div>
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { InningsWormSparkline } from "@/components/InningsWormSparkline";
import { RollingNumber } from "@/components/RollingNumber";
import { ScorecardDrawer } from "@/components/ScorecardDrawer";
import { TeamCrest } from "@/components/TeamCrest";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
} from "@/lib/ballFormat";
import { getFormatBadgeClasses } from "@/lib/matchFormats";
import {
  deriveBowlerFigures,
  deriveStrikerFigure,
} from "@/lib/scorecardStats";

function getChipBorderClass(tone: ReturnType<typeof getBallTone>): string {
  if (tone === "wicket") {
    return "border border-[#FF3B4E]/60 ring-1 ring-[#FF3B4E]/35 animate-pulse";
  }
  if (tone === "boundary") {
    return "border border-[#FFB020]/50";
  }
  return "border border-white/[0.08]";
}

function getProgressBarGradient(
  tone: "gold" | "emerald" | "crimson" | "azure",
): string {
  switch (tone) {
    case "emerald":
      return "from-emerald-500 to-[#00E599]";
    case "crimson":
      return "from-[#FF3B4E] to-amber-400";
    case "azure":
      return "from-sky-500 to-cyan-300";
    default:
      return "from-amber-500 to-yellow-300";
  }
}

export function BroadcastScorebug() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const view = useActiveMatchView();

  const { scorecard, balls, meta } = view;
  const activeInnings = scorecard?.currentInnings ?? 1;
  const battingTeam = scorecard?.battingTeam ?? view.teamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? view.teamB;
  const lastSixBalls = balls.slice(-6);
  const firstInnings = scorecard?.innings.find((inn) => inn.innings === 1);

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const target = scorecard?.target ?? null;
  const progressPercent =
    view.progressTotal > 0
      ? Math.min(100, Math.max(0, (view.progressCurrent / view.progressTotal) * 100))
      : 0;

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

  return (
    <section
      aria-label="Match scorecard"
      className="relative w-full overflow-hidden border-b border-white/[0.08] bg-[#0B0E14] px-3 py-3 sm:px-5 sm:py-3.5"
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_auto] lg:items-center lg:gap-6">
        <div
          className="flex min-w-0 items-center gap-2.5 sm:gap-3"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex shrink-0 items-center gap-1.5">
            <TeamCrest team={battingTeam} size="md" />
            <span className="text-[10px] font-semibold uppercase text-slate-400">
              vs
            </span>
            <TeamCrest team={bowlingTeam} size="sm" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-display text-2xl font-extrabold leading-none tracking-tight text-[#F3F6FA] sm:text-3xl">
                {battingTeam}
              </span>
              <span className="inline-flex items-baseline font-display text-3xl font-extrabold leading-none tracking-tight text-[#FBBF24] tabular-nums sm:text-[40px]">
                <RollingNumber value={runs} />
                <span className="mx-0.5 text-amber-500/50">/</span>
                <RollingNumber value={wickets} />
              </span>
              <span className="whitespace-nowrap font-mono text-xs tabular-nums text-slate-400 sm:text-sm">
                ({scorecard?.overs ?? "0.0"} /{" "}
                {(scorecard?.totalOvers ?? view.totalOvers).toFixed(1)} ov)
              </span>
              <span
                className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase ${getFormatBadgeClasses(meta.badgeTone)}`}
              >
                {meta.badgeText}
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
                    <span className="font-mono tabular-nums text-slate-400">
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
                <span>{meta.subtitle}</span>
              )}
              {view.extraBadge && (
                <>
                  <span className="text-white/15">·</span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.2 text-[10px] font-semibold tracking-wide text-slate-200">
                    {view.extraBadge}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="hidden items-center justify-center border-x border-white/[0.08] px-5 lg:flex">
          <InningsWormSparkline
            balls={balls}
            totalOvers={scorecard?.totalOvers ?? view.totalOvers}
            currentInnings={activeInnings}
            battingTeam={battingTeam}
          />
        </div>

        <div className="flex w-full flex-col gap-1.5 lg:w-auto lg:min-w-[270px] lg:items-end">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] font-semibold tracking-wider uppercase lg:justify-end">
            <span className="text-[#F5B800]">{view.primaryStatusLabel}</span>
            <span className="text-white/20">·</span>
            <span className="tabular-nums text-slate-300">
              {view.secondaryMetricLabel}
            </span>
          </div>

          <div
            className="h-1 w-full overflow-hidden bg-white/[0.08] lg:max-w-[300px]"
            role="progressbar"
            aria-valuenow={view.progressCurrent}
            aria-valuemin={0}
            aria-valuemax={view.progressTotal}
            aria-label="Match progress"
          >
            <div
              className={`h-full bg-gradient-to-r transition-[width] duration-500 ease-out ${getProgressBarGradient(view.progressTone)}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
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
              <span className="text-xs text-slate-400">No balls yet</span>
            ) : (
              lastSixBalls.map((ball) => {
                const tone = getBallTone(ball);
                return (
                  <span
                    key={`${meta.id}-${ball.seq}`}
                    title={`Over ${ball.over}.${ball.ballInOver} · SEQ #${ball.seq}`}
                    className={`ball-pop-in inline-flex h-[24px] min-w-[24px] items-center justify-center px-1 font-mono text-[11px] font-bold tabular-nums ${getBallChipClasses(tone)} ${getChipBorderClass(tone)}`}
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

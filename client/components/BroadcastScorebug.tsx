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
    return "border border-[#E11D48] bg-[#E11D48]/20 text-white";
  }
  if (tone === "boundary") {
    return "border border-[#F5B800]/65 bg-[#F5B800]/15 text-[#F5B800]";
  }
  return "border border-white/[0.1]";
}

function getProgressBarGradient(
  tone: "gold" | "emerald" | "crimson" | "azure",
): string {
  switch (tone) {
    case "emerald":
      return "from-emerald-500 to-[#00E599]";
    case "crimson":
      return "from-[#E11D48] to-amber-400";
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
      className="relative w-full border-b border-white/[0.08] bg-[#0B0E14]"
    >
      <div className="space-y-2.5 px-3 py-2.5 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex min-w-0 items-center gap-2"
            aria-live="polite"
            aria-atomic="true"
          >
            <TeamCrest team={battingTeam} size="sm" />
            <div className="flex min-w-0 items-baseline gap-1.5">
              <span className="font-display text-xl font-extrabold leading-none tracking-tight text-[#F3F6FA]">
                {battingTeam}
              </span>
              <span className="inline-flex items-baseline font-display text-2xl font-extrabold leading-none tracking-tight text-[#F5B800] tabular-nums">
                <RollingNumber value={runs} />
                <span className="mx-0.5 text-amber-500/50">/</span>
                <RollingNumber value={wickets} />
              </span>
              <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-zinc-400">
                ({scorecard?.overs ?? "0.0"}/{(scorecard?.totalOvers ?? view.totalOvers).toFixed(1)})
              </span>
            </div>
          </div>

          <span className="shrink-0 border border-[#F5B800]/35 bg-[#F5B800]/10 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide uppercase tabular-nums text-[#F5B800]">
            {view.primaryStatusLabel}
          </span>
        </div>

        <div
          className="h-1 w-full overflow-hidden bg-white/[0.08]"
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 truncate text-[11px] text-zinc-400">
            <strong className="font-semibold text-zinc-100">
              {scorecard?.currentBatter ?? "Waiting"}
            </strong>
            {strikerFigure && (
              <span className="ml-1 font-mono tabular-nums text-[#F5B800]">
                {strikerFigure.label}
              </span>
            )}
            <span className="mx-1.5 text-white/20">·</span>
            <strong className="font-semibold text-zinc-100">
              {scorecard?.currentBowler ?? "Waiting"}
            </strong>
            {bowlerFigures && (
              <span className="ml-1 font-mono tabular-nums text-zinc-300">
                {bowlerFigures.label}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {lastSixBalls.map((ball) => {
              const tone = getBallTone(ball);
              return (
                <span
                  key={`m-${meta.id}-${ball.seq}`}
                  className={`inline-flex h-[22px] min-w-[22px] items-center justify-center px-1 font-mono text-[10px] font-bold tabular-nums ${getBallChipClasses(tone)} ${getChipBorderClass(tone)}`}
                >
                  {getBallChipLabel(ball)}
                </span>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-label="Toggle full scorecard"
              className="ml-1 inline-flex h-[24px] items-center gap-0.5 border border-white/[0.12] bg-[#060709] px-1.5 text-[10px] font-semibold text-zinc-200 cursor-pointer"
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

      <div className="hidden lg:grid lg:min-h-[104px] lg:grid-cols-12 lg:items-center">
        <div
          className="col-span-4 min-w-0 px-5 py-3"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-1.5">
              <TeamCrest team={battingTeam} size="md" />
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                vs
              </span>
              <TeamCrest team={bowlingTeam} size="sm" />
            </div>

            <div className="flex min-w-0 items-baseline gap-2">
              <span className="font-display text-2xl font-extrabold leading-none tracking-tight text-[#F3F6FA]">
                {battingTeam}
              </span>
              <span className="inline-flex items-baseline font-display text-[38px] font-extrabold leading-none tracking-tight text-[#F5B800] tabular-nums">
                <RollingNumber value={runs} />
                <span className="mx-0.5 text-amber-500/50">/</span>
                <RollingNumber value={wickets} />
              </span>
              <span className="whitespace-nowrap font-mono text-xs tabular-nums text-zinc-400">
                ({scorecard?.overs ?? "0.0"} /{" "}
                {(scorecard?.totalOvers ?? view.totalOvers).toFixed(1)} ov)
              </span>
            </div>
          </div>

          <div className="mt-1.5 flex items-center gap-2 truncate text-[11px] text-zinc-400">
            <span
              className={`inline-flex shrink-0 items-center border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase ${getFormatBadgeClasses(meta.badgeTone)}`}
            >
              {meta.badgeText}
            </span>
            <span className="text-white/20">·</span>
            {firstInnings?.isCompleted && activeInnings === 2 ? (
              <span className="truncate font-mono tabular-nums text-zinc-300">
                {firstInnings.battingTeam} {firstInnings.runs}/{firstInnings.wickets}{" "}
                ({firstInnings.overs} ov)
                {target !== null ? ` · TARGET ${target}` : ""}
              </span>
            ) : (
              <span className="truncate">{meta.subtitle}</span>
            )}
          </div>
        </div>

        <div className="col-span-4 flex flex-col justify-center border-x border-white/[0.08] px-5 py-2.5">
          <div className="mb-1 flex items-center justify-between gap-2 truncate font-mono text-[10.5px] font-semibold tracking-wider uppercase">
            <span className="truncate text-[#F5B800]">{view.primaryStatusLabel}</span>
            <span className="shrink-0 tabular-nums text-zinc-300">
              {view.secondaryMetricLabel}
            </span>
          </div>
          <InningsWormSparkline
            balls={balls}
            totalOvers={scorecard?.totalOvers ?? view.totalOvers}
            currentInnings={activeInnings}
            battingTeam={battingTeam}
          />
        </div>

        <div className="col-span-4 flex flex-col justify-between gap-2.5 px-5 py-3">
          <div className="flex items-center justify-between gap-2 truncate text-xs text-zinc-400">
            <span className="truncate">
              Striker:{" "}
              <strong className="font-semibold text-zinc-100">
                {scorecard?.currentBatter ?? "Waiting"}
              </strong>
              {strikerFigure && (
                <span className="ml-1 font-mono text-[11px] tabular-nums text-[#F5B800]">
                  {strikerFigure.label}
                </span>
              )}
              <span className="mx-1.5 text-white/20">·</span>
              Bowler:{" "}
              <strong className="font-semibold text-zinc-100">
                {scorecard?.currentBowler ?? "Waiting"}
              </strong>
              {bowlerFigures && (
                <span className="ml-1 font-mono text-[11px] tabular-nums text-zinc-300">
                  {bowlerFigures.label}
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-1">
              {lastSixBalls.length === 0 ? (
                <span className="text-xs text-zinc-400">No balls yet</span>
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
              className={`inline-flex shrink-0 items-center gap-1 border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                drawerOpen
                  ? "border-[#00E599]/50 bg-[#00E599]/12 text-[#00E599]"
                  : "border-white/[0.12] bg-[#060709] text-zinc-200 hover:bg-white/[0.08] hover:text-white"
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

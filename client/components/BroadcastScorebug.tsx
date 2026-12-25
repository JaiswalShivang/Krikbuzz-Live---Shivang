"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { RollingNumber } from "@/components/RollingNumber";
import { ScorecardDrawer, type DrawerTab } from "@/components/ScorecardDrawer";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
} from "@/lib/ballFormat";
import { pluralize } from "@/lib/formatHelpers";
import {
  deriveBowlerFigures,
  deriveStrikerFigure,
} from "@/lib/scorecardStats";
import { getTeamMeta } from "@/lib/teamMeta";
import { computeWinProbability } from "@/lib/winProbability";

interface BroadcastScorebugProps {
  readonly drawerRequest?: { readonly tab: DrawerTab; readonly seq: number } | null;
  readonly compactMobile?: boolean;
}

export function BroadcastScorebug({
  drawerRequest = null,
  compactMobile = false,
}: BroadcastScorebugProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [preferredTab, setPreferredTab] = useState<DrawerTab | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const view = useActiveMatchView();

  useEffect(() => {
    if (!drawerRequest) {
      return;
    }
    queueMicrotask(() => {
      setPreferredTab(drawerRequest.tab);
      setDrawerOpen(true);
    });
    const timer = setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    return () => clearTimeout(timer);
  }, [drawerRequest]);

  const { scorecard, balls, meta } = view;
  const activeInnings = scorecard?.currentInnings ?? 1;
  const battingTeam = scorecard?.battingTeam ?? view.teamA;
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
    const overRuns = overBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
    return { overBalls, emptySlots, overNumber: currentOver + 1, overRuns };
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

  const battingMeta = getTeamMeta(winProb.battingTeam);
  const bowlingMeta = getTeamMeta(winProb.bowlingTeam);
  const isCompleted = scorecard?.status === "COMPLETED";

  const heroLighting =
    "radial-gradient(ellipse 46% 110% at 0% 50%, rgba(245,183,0,0.06) 0%, rgba(16,18,24,0) 75%)";

  const strikerSr =
    strikerFigure && strikerFigure.balls > 0
      ? Math.round((strikerFigure.runs / strikerFigure.balls) * 100)
      : 0;

  const centerStatusText =
    isCompleted && scorecard?.resultText
      ? scorecard.resultText
      : activeInnings === 2 && winProb.runsNeeded !== null
        ? `Need ${winProb.runsNeeded} off ${winProb.ballsRemaining}`
        : `${activeInnings === 1 ? "1st" : "2nd"} Inn · ${pluralize(winProb.ballsRemaining, "ball")} left`;

  return (
    <section
      ref={sectionRef}
      aria-label="Match scorecard"
      className="relative w-full border-b border-white/[0.08] bg-[#101218]"
      style={{ backgroundImage: heroLighting }}
    >
      <div className={`${compactMobile ? "px-3 py-2" : "space-y-2.5 px-3 py-3"} lg:hidden`}>
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex min-w-0 items-center gap-2"
            aria-live="polite"
            aria-atomic="true"
          >
            <CountryFlag code={battingTeam} size="sm" />
            <div className={`flex ${compactMobile ? "min-h-[30px]" : "min-h-[40px]"} min-w-0 items-center gap-1.5`}>
              <span className={`font-display ${compactMobile ? "text-lg" : "text-xl"} font-extrabold leading-none tracking-tight text-[#F4F5F7]`}>
                {battingTeam}
              </span>
              <span className={`inline-flex ${compactMobile ? "min-h-[26px] text-2xl" : "min-h-[36px] text-3xl"} items-center font-display font-extrabold leading-none tracking-tight text-[#F4F5F7] tabular-nums`}>
                {!scorecard && balls.length === 0 ? (
                  <span
                    role="status"
                    className="inline-block h-[26px] w-14 rounded bg-gradient-to-r from-white/[0.04] via-white/[0.1] to-white/[0.04] animate-pulse"
                    aria-label="Loading score"
                  />
                ) : (
                  <>
                    <RollingNumber value={runs} />
                    <span className="mx-0.5 leading-none text-[#9CA3AF]">/</span>
                    <RollingNumber value={wickets} />
                  </>
                )}
              </span>
              <span className="whitespace-nowrap rounded bg-[#07080B]/75 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#F4F5F7]">
                {scorecard?.overs ?? "0.0"}/{totalOvers.toFixed(1)}
              </span>
            </div>
          </div>

          <span className="shrink-0 font-mono text-[10px] font-semibold tracking-wider uppercase tabular-nums text-[#F5B700]">
            {activeInnings === 2 && winProb.requiredRate !== null
              ? `RRR ${winProb.requiredRate.toFixed(2)}`
              : `CRR ${(scorecard?.runRate ?? 0).toFixed(2)}`}
          </span>
        </div>

        {!compactMobile && (
          <>

        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] font-bold tabular-nums">
            <span className={battingMeta.textClass}>
              {winProb.battingTeam} {winProb.battingPct}%
            </span>
            <span className="text-[#9AA7B8]">{centerStatusText}</span>
            <span className={bowlingMeta.textClass}>
              {winProb.bowlingPct}% {winProb.bowlingTeam}
            </span>
          </div>
          <div
            className="relative h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: bowlingMeta.barColor }}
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
                backgroundColor: battingMeta.barColor,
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

        <div className="space-y-1.5">
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-[#9AA7B8]">
            <div className="flex min-w-0 items-center gap-1.5">
              <PlayerAvatar
                name={scorecard?.currentBatter ?? "Waiting"}
                teamCode={battingMeta.code}
                size="xs"
                accent="amber"
              />
              <strong className="truncate font-semibold text-[#F5F7FA]">
                {scorecard?.currentBatter ?? "Waiting"}
              </strong>
              <span className="hidden shrink-0 font-mono text-[8.5px] font-semibold uppercase text-[#9CA3AF] sm:inline">
                BAT
              </span>
              {strikerFigure && (
                <span className="shrink-0 font-mono tabular-nums text-[#F5B700]">
                  {strikerFigure.runs}* ({strikerFigure.balls})
                </span>
              )}
            </div>
            <span className="shrink-0 text-white/20">·</span>
            <div className="flex min-w-0 items-center gap-1.5">
              <PlayerAvatar
                name={scorecard?.currentBowler ?? "Waiting"}
                teamCode={bowlingMeta.code}
                size="xs"
                accent="cyan"
              />
              <strong className="truncate font-semibold text-[#F5F7FA]">
                {scorecard?.currentBowler ?? "Waiting"}
              </strong>
              <span className="hidden shrink-0 font-mono text-[8.5px] font-semibold uppercase text-[#9CA3AF] sm:inline">
                BOWL
              </span>
              {bowlerFigures && (
                <span className="shrink-0 font-mono tabular-nums text-[#9AA7B8]">
                  {bowlerFigures.wickets}-{bowlerFigures.runs}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="slim-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
              {currentOverStrip.overBalls.map((ball) => {
                const tone = getBallTone(ball);
                return (
                  <span
                    key={`m-${meta.id}-${ball.seq}`}
                    className={`inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-md px-1 font-mono text-[10px] tabular-nums ${getBallChipClasses(tone)}`}
                  >
                    {getBallChipLabel(ball)}
                  </span>
                );
              })}
              {Array.from({ length: currentOverStrip.emptySlots }, (_, idx) => (
                <span
                  key={`m-empty-${idx}`}
                  aria-hidden="true"
                  className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[4px] border border-dashed border-white/[0.24] bg-[#07080B]/70"
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-label="Toggle full scorecard"
              className={`inline-flex h-[24px] shrink-0 items-center gap-0.5 rounded-md border px-2 text-[10px] font-semibold cursor-pointer ${
                drawerOpen
                  ? "border-[#F5B700]/50 bg-[#F5B700]/14 text-[#F5B700]"
                  : "border-white/[0.14] bg-[#171B24] text-[#F4F5F7]"
              }`}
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
          </>
        )}
      </div>

      <div className="hidden lg:grid lg:min-h-[108px] lg:grid-cols-12 lg:items-center">
        <div
          className="col-span-4 min-w-0 px-5 py-3"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex items-center gap-3.5">
            <CountryFlag code={battingTeam} size="lg" />
            <div className="min-w-0">
              <div className="flex h-[52px] items-center gap-2.5 overflow-hidden">
                <span className="font-display text-3xl font-extrabold leading-none tracking-tight text-[#F5F7FA]">
                  {battingTeam}
                </span>
                <span className="inline-flex h-[48px] items-center overflow-hidden font-display text-[48px] font-extrabold leading-none tracking-tight text-[#F5F7FA] tabular-nums">
                  {!scorecard && balls.length === 0 ? (
                    <span
                      role="status"
                      className="inline-block h-[38px] w-24 rounded bg-gradient-to-r from-white/[0.04] via-white/[0.1] to-white/[0.04] animate-pulse"
                      aria-label="Loading score"
                    />
                  ) : (
                    <>
                      <RollingNumber value={runs} />
                      <span className="mx-0.5 leading-none text-[#9AA7B8]">/</span>
                      <RollingNumber value={wickets} />
                    </>
                  )}
                </span>
                <span className="whitespace-nowrap rounded-md border border-white/[0.1] bg-[#07080B]/70 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#F4F5F7]">
                  ({scorecard?.overs ?? "0.0"} / {totalOvers.toFixed(1)} OV)
                </span>
              </div>

              <div className="mt-1.5 truncate text-xs text-[#9CA3AF]">
                {firstInnings?.isCompleted && activeInnings === 2
                  ? `Target ${target ?? 0} · ${firstInnings.battingTeam} ${firstInnings.runs}/${firstInnings.wickets} (${firstInnings.overs} ov)`
                  : `1st Innings · vs ${bowlingMeta.fullName}`}
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-4 flex flex-col justify-center gap-2 border-x border-white/[0.08] px-5 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums">
            <span className={`font-mono ${battingMeta.textClass}`}>
              {winProb.battingTeam} {winProb.battingPct}%
            </span>
            <span className="rounded-full border border-white/[0.08] bg-[#07080B]/80 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#E5E7EB]">
              {centerStatusText}
            </span>
            <span className={`font-mono ${bowlingMeta.textClass}`}>
              {winProb.bowlingPct}% {winProb.bowlingTeam}
            </span>
          </div>

          <div
            className="relative h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: bowlingMeta.barColor }}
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
                backgroundColor: battingMeta.barColor,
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

          <div className="flex items-center justify-center gap-3 text-[11px] tabular-nums text-[#9AA7B8]">
            <span>
              Run Rate{" "}
              <strong className="font-mono text-[#F5F7FA]">
                {(scorecard?.runRate ?? 0).toFixed(2)}
              </strong>
            </span>
            <span className="text-white/20">·</span>
            {activeInnings === 2 && winProb.requiredRate !== null ? (
              <span>
                Required{" "}
                <strong className="font-mono text-[#FBBF24]">
                  {winProb.requiredRate.toFixed(2)}
                </strong>
              </span>
            ) : (scorecard?.legalBalls ?? 0) > 0 || runs > 0 ? (
              <span>
                Projected{" "}
                <strong className="font-mono text-[#F5F7FA]">
                  {winProb.projectedScore}
                </strong>
              </span>
            ) : (
              <span>
                Projected{" "}
                <strong className="font-mono text-[#9CA3AF]">—</strong>
              </span>
            )}
          </div>
        </div>

        <div className="col-span-4 flex flex-col justify-between gap-2 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[#F5B700]/25 bg-[#141821] px-2.5 py-1.5">
              <PlayerAvatar
                name={scorecard?.currentBatter ?? "Waiting"}
                teamCode={battingMeta.code}
                size="md"
                accent="amber"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-bold text-[#F4F5F7]">
                    {scorecard?.currentBatter ?? "Waiting"}
                  </span>
                  <span className="shrink-0 font-mono text-[9px] font-semibold tracking-wider uppercase text-[#9CA3AF]">
                    BAT
                  </span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                  {strikerFigure ? (
                    <>
                      <strong className="font-bold text-[#F5B700]">
                        {strikerFigure.runs}*
                      </strong>{" "}
                      ({strikerFigure.balls}) · SR {strikerSr}
                    </>
                  ) : (
                    <span>At crease</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[#22D3EE]/25 bg-[#141821] px-2.5 py-1.5">
              <PlayerAvatar
                name={scorecard?.currentBowler ?? "Waiting"}
                teamCode={bowlingMeta.code}
                size="md"
                accent="cyan"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-bold text-[#F4F5F7]">
                    {scorecard?.currentBowler ?? "Waiting"}
                  </span>
                  <span className="shrink-0 font-mono text-[9px] font-semibold tracking-wider uppercase text-[#9CA3AF]">
                    BOWL
                  </span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                  {bowlerFigures ? (
                    <>
                      <strong className="font-bold text-[#22D3EE]">
                        {bowlerFigures.wickets}-{bowlerFigures.runs}
                      </strong>{" "}
                      ({bowlerFigures.overs} ov)
                    </>
                  ) : (
                    <span>Bowling</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="mr-0.5 whitespace-nowrap font-mono text-[9.5px] font-semibold tracking-wider uppercase text-[#9CA3AF]">
                This Over
              </span>
              {currentOverStrip.overBalls.map((ball) => {
                const tone = getBallTone(ball);
                return (
                  <span
                    key={`${meta.id}-${ball.seq}`}
                    title={`Over ${ball.over}.${ball.ballInOver} · SEQ #${ball.seq}`}
                    className={`ball-pop-in inline-flex h-[26px] min-w-[26px] items-center justify-center rounded-[4px] px-1 font-mono text-[11px] tabular-nums ${getBallChipClasses(tone)}`}
                  >
                    {getBallChipLabel(ball)}
                  </span>
                );
              })}
              {Array.from({ length: currentOverStrip.emptySlots }, (_, idx) => (
                <span
                  key={`empty-${idx}`}
                  aria-hidden="true"
                  className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-[4px] border border-dashed border-white/[0.24] bg-[#07080B]/70"
                />
              ))}
            </div>
            <span className="shrink-0 rounded-md border border-white/[0.08] bg-[#0B0E14] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#9CA3AF]">
              Ov {currentOverStrip.overNumber} · {pluralize(currentOverStrip.overRuns, "run")}
            </span>
          </div>
        </div>
      </div>

      {!compactMobile && (
        <div className="px-3 pb-2 lg:hidden">
          <ScorecardDrawer open={drawerOpen} preferredTab={preferredTab} />
        </div>
      )}
    </section>
  );
}

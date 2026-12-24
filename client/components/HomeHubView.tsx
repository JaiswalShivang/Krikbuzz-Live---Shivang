"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  ClipboardList,
  MessageSquare,
  Sparkles,
  Target,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { InningsWormSparkline } from "@/components/InningsWormSparkline";
import { RollingNumber } from "@/components/RollingNumber";
import { TeamCrest } from "@/components/TeamCrest";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import {
  getBallChipClasses,
  getBallChipLabel,
  getBallTone,
  stripOverPrefix,
} from "@/lib/ballFormat";
import { pluralize } from "@/lib/formatHelpers";
import {
  deriveInningsBattingStats,
  deriveInningsBowlingStats,
  deriveOverSummaries,
} from "@/lib/scorecardStats";
import { getTeamMeta } from "@/lib/teamMeta";
import { computeWinProbability } from "@/lib/winProbability";
import { hasPredictedOver, useMatchStore } from "@/store/useMatchStore";
import type { PredictionBucket } from "@/types/krikbuzz";

export interface LiveDestinationOptions {
  readonly tab?: "predict" | "chat" | "ask";
  readonly drawerTab?: "scorecard" | "graphs" | "overs" | "squads";
  readonly preselectBucket?: PredictionBucket;
  readonly askPrompt?: string;
  readonly focusChat?: boolean;
}

interface HomeHubViewProps {
  readonly onNavigate: (options?: LiveDestinationOptions) => void;
}

interface TickerFixture {
  readonly id: string;
  readonly kind: "RESULT" | "UPCOMING" | "SCHEDULED";
  readonly tag: string;
  readonly label: string;
  readonly detail: string;
}

const SECONDARY_TICKERS: readonly TickerFixture[] = [
  {
    id: "nz-vs-pak",
    kind: "RESULT",
    tag: "RESULT",
    label: "NZ 68/3 · PAK 65/4",
    detail: "NZ won by 3r",
  },
  {
    id: "eng-vs-sa",
    kind: "UPCOMING",
    tag: "8:00 PM",
    label: "ENG vs SA",
    detail: "T20 Clash",
  },
  {
    id: "wi-vs-ban",
    kind: "UPCOMING",
    tag: "TOMORROW",
    label: "WI vs BAN",
    detail: "Night Series",
  },
  {
    id: "sl-vs-afg",
    kind: "SCHEDULED",
    tag: "FRI",
    label: "SL vs AFG",
    detail: "Warmup",
  },
];

const PREDICT_BUCKETS: readonly {
  readonly value: PredictionBucket;
  readonly label: string;
  readonly sub: string;
  readonly bar: string;
}[] = [
  { value: "0-5", label: "0–5", sub: "Quiet", bar: "bg-[#22D3EE]" },
  { value: "6-10", label: "6–10", sub: "Steady", bar: "bg-[#F5B700]" },
  { value: "11+", label: "11+", sub: "Big over", bar: "bg-[#FF9F1C]" },
];

const ASK_STARTERS = [
  "Who is scoring fastest right now?",
  "Summarize the last over",
] as const;

export function HomeHubView({ onNavigate }: HomeHubViewProps) {
  const view = useActiveMatchView();
  const leaderboard = useMatchStore((state) => state.leaderboard);
  const chat = useMatchStore((state) => state.chat);
  const predictionsByKey = useMatchStore((state) => state.predictionsByKey);

  const [reminders, setReminders] = useState<Readonly<Record<string, boolean>>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showReminderToast = (text: string) => {
    setToast(text);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2600);
  };

  const handleTickerClick = (item: TickerFixture) => {
    if (item.kind === "RESULT") {
      setResultModalOpen(true);
      return;
    }
    setReminders((prev) => {
      const nextSet = !prev[item.id];
      showReminderToast(
        nextSet
          ? `Reminder set for ${item.label}`
          : `Reminder removed for ${item.label}`,
      );
      return { ...prev, [item.id]: nextSet };
    });
  };

  const { scorecard, balls, teamA, teamB, totalOvers } = view;
  const activeInnings = scorecard?.currentInnings ?? 1;
  const maxOvers = scorecard?.totalOvers ?? totalOvers;
  const battingTeam = scorecard?.battingTeam ?? teamA;
  const bowlingTeam = scorecard?.bowlingTeam ?? teamB;
  const isCompleted = scorecard?.status === "COMPLETED";

  const battingMeta = getTeamMeta(battingTeam);
  const bowlingMeta = getTeamMeta(bowlingTeam);
  const firstInnings = scorecard?.innings.find((inn) => inn.innings === 1) ?? null;

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const oversText = scorecard?.overs ?? "0.0";
  const runRate = scorecard?.runRate ?? 0;

  const winProb = useMemo(
    () => computeWinProbability(scorecard, teamA, teamB, totalOvers),
    [scorecard, teamA, teamB, totalOvers],
  );

  const telemetry = useMemo(() => {
    const innBalls = balls.filter((b) => b.innings === activeInnings);
    const legalInInnings = innBalls.filter((b) => b.isLegal).length;
    const currentOver = Math.min(
      Math.max(0, maxOvers - 1),
      Math.floor(legalInInnings / 6),
    );
    const legalInCurrentOver = legalInInnings % 6;
    const overBalls = innBalls.filter((b) => b.over === currentOver);
    const stripBalls = overBalls.length > 0 ? overBalls.slice(-6) : innBalls.slice(-6);
    const stripEmpty = Math.max(0, 6 - stripBalls.length);

    const battingStats = deriveInningsBattingStats(
      balls,
      activeInnings,
      scorecard?.currentBatter ?? null,
    );
    const bowlingStats = deriveInningsBowlingStats(balls, activeInnings);
    const overSummaries = deriveOverSummaries(balls, activeInnings, maxOvers);
    const activeOverSummary =
      overSummaries.find((o) => o.over === currentOver) ?? null;

    const notOut = battingStats.filter((b) => !b.isOut);
    const creaseBatters = [...notOut]
      .sort((a, b) => Number(b.isStriker) - Number(a.isStriker))
      .slice(0, 2);
    const displayBatters =
      creaseBatters.length > 0
        ? creaseBatters
        : [...battingStats].slice(-2).reverse();

    const activeBowler =
      bowlingStats.find((b) => b.name === scorecard?.currentBowler) ??
      bowlingStats.at(-1) ??
      null;

    const recentThree = [...balls].sort((a, b) => b.seq - a.seq).slice(0, 3);
    const latestBall = recentThree[0] ?? null;

    const nextOpenOver =
      currentOver + 1 < maxOvers
        ? { innings: activeInnings, over: currentOver + 1 }
        : activeInnings === 1
          ? { innings: 2, over: 0 }
          : { innings: activeInnings, over: currentOver };

    const overAlreadyStarted =
      nextOpenOver.innings === activeInnings &&
      (innBalls.some((b) => b.over === nextOpenOver.over) ||
        legalInInnings > nextOpenOver.over * 6);

    const ballsLeftBeforeLock = isCompleted
      ? 0
      : Math.max(0, 6 - legalInCurrentOver);

    return {
      currentOver,
      overBalls,
      stripBalls,
      stripEmpty,
      activeOverSummary,
      displayBatters,
      activeBowler,
      recentThree,
      latestBall,
      nextOpenOver,
      predictionLocked: isCompleted || overAlreadyStarted,
      ballsLeftBeforeLock,
    };
  }, [balls, activeInnings, maxOvers, scorecard, isCompleted]);

  const tickerTeamLineA = (() => {
    const inn = scorecard?.innings.find(
      (e) => e.battingTeam.toUpperCase() === teamA.toUpperCase(),
    );
    return inn ? `${teamA} ${inn.runs}/${inn.wickets}` : `${teamA} ${runs}/${wickets}`;
  })();

  const tickerTeamLineB = (() => {
    const inn = scorecard?.innings.find(
      (e) => e.battingTeam.toUpperCase() === teamB.toUpperCase(),
    );
    if (!inn || (inn.legalBalls === 0 && inn.runs === 0 && inn.innings === 2 && !inn.isCompleted)) {
      return teamB;
    }
    return `${teamB} ${inn.runs}/${inn.wickets} (${inn.overs})`;
  })();

  const chaseRibbonRight =
    isCompleted && scorecard?.resultText
      ? scorecard.resultText
      : activeInnings === 2 &&
          firstInnings?.isCompleted &&
          scorecard?.target !== null
        ? `Chasing ${scorecard?.target}`
        : `Innings ${activeInnings}`;

  const winCaptionRight =
    isCompleted && scorecard?.resultText
      ? scorecard.resultText
      : activeInnings === 2 &&
          firstInnings?.isCompleted &&
          winProb.runsNeeded !== null
        ? `${battingMeta.fullName} need ${pluralize(winProb.runsNeeded, "run")} off ${pluralize(winProb.ballsRemaining, "ball")}`
        : scorecard && scorecard.legalBalls === 0 && scorecard.runs === 0
          ? "Waiting for first ball"
          : "First innings in progress";

  const opponentScoreLabel =
    activeInnings === 2 && firstInnings
      ? `${firstInnings.runs}/${firstInnings.wickets} (${firstInnings.overs} ov)`
      : "Yet to bat";

  const nextPick = hasPredictedOver(
    predictionsByKey,
    telemetry.nextOpenOver.innings,
    telemetry.nextOpenOver.over,
  );
  const topLeader = leaderboard[0] ?? null;
  const recentChat = chat.slice(-2);

  const ringRadius = 23;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringRatio = Math.max(0, Math.min(1, telemetry.ballsLeftBeforeLock / 6));
  const ringOffset = ringCircumference * (1 - ringRatio);
  const ringColor =
    telemetry.ballsLeftBeforeLock <= 1
      ? "#D91636"
      : telemetry.ballsLeftBeforeLock <= 3
        ? "#FF9F1C"
        : "#F5B700";

  return (
    <div className="slim-scroll flex-1 overflow-y-auto bg-[#07080B] pb-[calc(env(safe-area-inset-bottom)+74px)] lg:pb-6">
      {toast && (
        <div
          className="toast-pop fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-lg border border-[#F5B700]/45 bg-[#101218]/96 px-4 py-2 text-xs font-semibold text-[#F5B700] shadow-lg backdrop-blur-md lg:bottom-6"
          role="status"
          aria-live="polite"
        >
          <Bell className="h-3.5 w-3.5 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div
        className="w-full border-b border-white/[0.08] bg-[#0C0E14]"
        aria-label="Broadcast score ticker"
      >
        <div className="slim-scroll mx-auto flex h-11 max-w-[1320px] items-center divide-x divide-white/[0.08] overflow-x-auto px-3 lg:px-6">
          <button
            type="button"
            onClick={() => onNavigate()}
            className="flex h-full shrink-0 items-center gap-2.5 border-l-2 border-l-[#F5B700] bg-[#101218] pr-4 pl-3 text-left transition hover:bg-[#171B24] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#D91636] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider text-white uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              <span>LIVE</span>
            </span>
            <span className="font-mono text-[11px] font-semibold whitespace-nowrap text-[#F4F5F7] tabular-nums">
              {tickerTeamLineA} vs {tickerTeamLineB}
              {activeInnings === 1 ? ` (${oversText})` : ""}
            </span>
          </button>

          {SECONDARY_TICKERS.map((item) => {
            const reminded = Boolean(reminders[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTickerClick(item)}
                className="flex h-full shrink-0 items-center gap-2 px-4 text-left transition hover:bg-[#101218] cursor-pointer"
              >
                <span className="rounded-[3px] border border-white/[0.12] bg-[#171B24] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider text-[#9CA3AF] uppercase">
                  {item.tag}
                </span>
                <span className="font-mono text-[11px] font-medium whitespace-nowrap text-[#E5E7EB]">
                  {item.label}
                </span>
                <span className="font-sans text-[11px] whitespace-nowrap text-[#9CA3AF]">
                  · {reminded ? "Reminder on" : item.detail}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1320px] px-3 py-4 lg:px-6 lg:py-5">
        <h1 className="sr-only">
          Krikbuzz Live — {battingMeta.fullName} vs {bowlingMeta.fullName} Matchday Desk
        </h1>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <section
              aria-label="Live match hero"
              className="relative overflow-hidden rounded-xl border border-white/[0.09] bg-[#101218]"
            >
              <div
                className="h-[2px] w-full bg-gradient-to-r from-[#F5B700] via-[#FF9F1C] to-[#22D3EE]"
                aria-hidden="true"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  {isCompleted ? (
                    <span className="inline-flex items-center rounded-[4px] border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#F4F5F7] uppercase">
                      RESULT
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#D91636] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white uppercase">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      <span>LIVE BROADCAST</span>
                    </span>
                  )}
                  <span className="font-mono text-[11px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                    KRIKBUZZ CUP · {maxOvers}-OVER T5
                  </span>
                </div>
                <span className="rounded-[4px] border border-white/[0.1] bg-[#171B24] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#22D3EE]">
                  {chaseRibbonRight}
                </span>
              </div>

              <div
                className="px-4 py-4 lg:hidden"
                aria-live="polite"
                aria-atomic="true"
              >
                <div className="grid grid-cols-3 items-center gap-2 text-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <TeamCrest team={battingTeam} size="md" />
                    <span className="font-display text-sm font-bold text-[#F4F5F7]">
                      {battingMeta.fullName}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="font-mono text-[10px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                      VS
                    </span>
                    <div className="mt-0.5 inline-flex h-[38px] items-center overflow-hidden font-mono text-[32px] font-bold leading-none tracking-tight text-white tabular-nums">
                      <RollingNumber value={runs} />
                      <span className="mx-0.5 text-[#9CA3AF]">/</span>
                      <RollingNumber value={wickets} />
                    </div>
                    <span className="mt-1 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                      ({oversText} ov)
                    </span>
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <TeamCrest team={bowlingTeam} size="md" />
                    <span className="font-display text-sm font-bold text-[#F4F5F7]">
                      {bowlingMeta.fullName}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[#9CA3AF]">
                      {opponentScoreLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className="hidden grid-cols-12 items-center gap-4 px-5 py-5 lg:grid"
                aria-live="polite"
                aria-atomic="true"
              >
                <div className="col-span-4 flex items-center gap-3.5">
                  <TeamCrest team={battingTeam} size="lg" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-2xl font-bold tracking-wide text-[#F4F5F7] uppercase">
                      {battingMeta.fullName}
                    </div>
                    <span className="mt-0.5 inline-flex items-center rounded-[4px] border border-[#F5B700]/40 bg-[#F5B700]/12 px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-[#F5B700] uppercase">
                      {isCompleted ? "FINAL" : "BATTING"}
                    </span>
                  </div>
                </div>

                <div className="col-span-4 text-center">
                  <div className="inline-flex h-[56px] items-center justify-center overflow-hidden font-mono text-[54px] font-bold leading-none tracking-tight text-white tabular-nums">
                    <RollingNumber value={runs} />
                    <span className="mx-1 text-[#9CA3AF]">/</span>
                    <RollingNumber value={wickets} />
                  </div>
                  <div className="mt-1.5 font-mono text-xs tabular-nums text-[#9CA3AF]">
                    {oversText} / {maxOvers.toFixed(1)} ov · CRR {runRate.toFixed(2)}
                    {activeInnings === 2 &&
                    winProb.requiredRate !== null &&
                    !isCompleted
                      ? ` · RRR ${winProb.requiredRate.toFixed(2)}`
                      : ""}
                  </div>
                </div>

                <div className="col-span-4 flex items-center justify-end gap-3.5 text-right">
                  <div className="min-w-0">
                    <div className="truncate font-display text-2xl font-bold tracking-wide text-[#F4F5F7] uppercase">
                      {bowlingMeta.fullName}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#9CA3AF]">
                      {opponentScoreLabel}
                    </div>
                  </div>
                  <TeamCrest team={bowlingTeam} size="lg" />
                </div>
              </div>

              <div className="grid grid-cols-1 items-center gap-4 px-5 pb-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <div
                    className="h-[6px] w-full overflow-hidden rounded-full bg-[#171B24]"
                    role="progressbar"
                    aria-valuenow={winProb.battingPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${battingMeta.fullName} win probability ${winProb.battingPct}%`}
                  >
                    <div
                      className="h-full transition-all duration-500 ease-out"
                      style={{
                        width: `${winProb.battingPct}%`,
                        backgroundColor: battingMeta.barColor,
                      }}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                    <span className="text-[#9CA3AF]">
                      <strong className={battingMeta.textClass}>
                        {battingMeta.code} {winProb.battingPct}%
                      </strong>
                      <span className="mx-1.5 text-white/25">|</span>
                      <strong className={bowlingMeta.textClass}>
                        {winProb.bowlingPct}% {bowlingMeta.code}
                      </strong>
                    </span>
                    <span className="font-sans text-xs font-semibold text-[#F5B700]">
                      {winCaptionRight}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-white/[0.06] bg-[#0B0D12] px-3 py-1.5 lg:col-span-5">
                  <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                    <span>Run Progression</span>
                    <span className="text-[#F5B700]">Inn {activeInnings}</span>
                  </div>
                  <InningsWormSparkline
                    balls={balls}
                    totalOvers={maxOvers}
                    currentInnings={activeInnings}
                    battingTeam={battingTeam}
                    compact
                  />
                </div>
              </div>

              <div className="flex flex-col items-stretch justify-between gap-3 border-t border-white/[0.08] bg-[#0B0D12] px-5 py-3.5 sm:flex-row sm:items-center">
                <div className="flex w-full min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex shrink-0 items-center gap-1.5">
                    {telemetry.stripBalls.map((ball) => {
                      const tone = getBallTone(ball);
                      return (
                        <span
                          key={`hero-${ball.seq}`}
                          className={`inline-flex h-[28px] min-w-[28px] items-center justify-center rounded-[4px] px-1.5 font-mono text-[11px] tabular-nums ${getBallChipClasses(tone)}`}
                        >
                          {getBallChipLabel(ball)}
                        </span>
                      );
                    })}
                    {Array.from({ length: telemetry.stripEmpty }, (_, idx) => (
                      <span
                        key={`hero-empty-${idx}`}
                        aria-hidden="true"
                        className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[4px] border border-dashed border-white/[0.14] bg-[#07080B]"
                      />
                    ))}
                  </div>

                  <p className="min-w-0 flex-1 truncate font-sans text-xs text-[#D1D5DB]">
                    {telemetry.latestBall ? (
                      <>
                        <span className="mr-1.5 font-mono font-bold text-[#F5B700]">
                          {telemetry.latestBall.over}.{telemetry.latestBall.ballInOver}
                        </span>
                        <span className="font-semibold text-[#F4F5F7]">
                          {telemetry.latestBall.bowler} to {telemetry.latestBall.batter}
                        </span>
                        <span className="mx-1.5 text-white/25">—</span>
                        <span>
                          {telemetry.latestBall.commentary
                            ? stripOverPrefix(telemetry.latestBall.commentary)
                            : getBallChipLabel(telemetry.latestBall)}
                        </span>
                      </>
                    ) : (
                      <span className="text-[#9CA3AF]">
                        Connecting to live ball-by-ball commentary stream...
                      </span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate()}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#F5B700] px-5 text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] active:scale-[0.985] cursor-pointer sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/70"
                >
                  <span>Launch Live 2.5D Stadium</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            <div className="mt-3 grid grid-cols-3 gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => onNavigate({ drawerTab: "scorecard" })}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101218] text-xs font-semibold text-[#F4F5F7] cursor-pointer"
              >
                <ClipboardList className="h-3.5 w-3.5 text-[#F5B700]" />
                <span>Scorecard</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ tab: "predict" })}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101218] text-xs font-semibold text-[#F4F5F7] cursor-pointer"
              >
                <Target className="h-3.5 w-3.5 text-[#22D3EE]" />
                <span>Predict</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ tab: "chat", focusChat: true })}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101218] text-xs font-semibold text-[#F4F5F7] cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#F5B700]" />
                <span>Chat</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101218] p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-mono text-[11px] font-bold tracking-wider text-[#F4F5F7] uppercase">
                      At The Crease
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate({ drawerTab: "scorecard" })}
                      className="font-sans text-[11px] font-semibold text-[#22D3EE] transition hover:underline cursor-pointer"
                    >
                      Full Scorecard →
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {telemetry.displayBatters.length > 0 ? (
                      telemetry.displayBatters.map((batter, idx) => (
                        <div
                          key={batter.name}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0B0D12] px-2.5 py-1.5"
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                batter.isStriker ? "bg-[#F5B700]" : "bg-[#9CA3AF]"
                              }`}
                            />
                            <span className="truncate font-sans text-xs font-semibold text-[#F4F5F7]">
                              {batter.name}
                              {batter.isStriker ? "*" : ""}
                            </span>
                            <span className="font-mono text-[9.5px] text-[#9CA3AF] uppercase">
                              {batter.isStriker ? "STR" : idx === 1 ? "NON" : ""}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                            <strong className="text-[#F4F5F7]">{batter.runs}</strong>{" "}
                            ({batter.balls}) · SR {Math.round(batter.strikeRate)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-lg border border-white/[0.07] bg-[#0B0D12] px-2.5 py-2 text-xs text-[#9CA3AF]">
                        Opening batters taking guard...
                      </div>
                    )}

                    {telemetry.activeBowler && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0B0D12] px-2.5 py-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#22D3EE]" />
                          <span className="truncate font-sans text-xs font-semibold text-[#F4F5F7]">
                            {telemetry.activeBowler.name}
                          </span>
                          <span className="font-mono text-[9.5px] text-[#9CA3AF] uppercase">
                            BOWL
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                          <strong className="text-[#F4F5F7]">
                            {telemetry.activeBowler.wickets}-
                            {telemetry.activeBowler.runs}
                          </strong>{" "}
                          ({telemetry.activeBowler.overs})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#07080B] px-2.5 py-1.5">
                    <span className="shrink-0 font-mono text-[10.5px] font-bold text-[#F5B700]">
                      OV {telemetry.currentOver + 1}:{" "}
                      {telemetry.activeOverSummary
                        ? `${telemetry.activeOverSummary.runs}/${telemetry.activeOverSummary.wickets}`
                        : "0/0"}
                    </span>
                    <div className="flex items-center gap-1">
                      {telemetry.overBalls.slice(-6).map((ball) => {
                        const tone = getBallTone(ball);
                        return (
                          <span
                            key={`mini-${ball.seq}`}
                            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] px-1 font-mono text-[9.5px] tabular-nums ${getBallChipClasses(tone)}`}
                          >
                            {getBallChipLabel(ball)}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate({ drawerTab: "scorecard" })}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-[#171B24] text-[11px] font-semibold text-[#F4F5F7] transition hover:border-[#F5B700]/45 cursor-pointer"
                  >
                    <ClipboardList className="h-3 w-3 text-[#F5B700]" />
                    <span>Scorecard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ drawerTab: "graphs" })}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-[#171B24] text-[11px] font-semibold text-[#F4F5F7] transition hover:border-[#F5B700]/45 cursor-pointer"
                  >
                    <BarChart3 className="h-3 w-3 text-[#22D3EE]" />
                    <span>Graphs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ drawerTab: "squads" })}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-[#171B24] text-[11px] font-semibold text-[#F4F5F7] transition hover:border-[#F5B700]/45 cursor-pointer"
                  >
                    <Users className="h-3 w-3 text-[#F5B700]" />
                    <span>Squads</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101218] p-4">
                <h2 className="font-mono text-[11px] font-bold tracking-wider text-[#F4F5F7] uppercase">
                  Over-by-Over Predict · Ov {telemetry.nextOpenOver.over + 1}
                </h2>

                <div className="my-3 flex items-center gap-3.5">
                  <div
                    role="img"
                    aria-label={
                      telemetry.predictionLocked
                        ? "Prediction locked"
                        : `${pluralize(telemetry.ballsLeftBeforeLock, "ball")} left before lock`
                    }
                    className="relative inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center"
                  >
                    <svg viewBox="0 0 56 56" className="h-[56px] w-[56px] -rotate-90">
                      <circle
                        cx="28"
                        cy="28"
                        r={ringRadius}
                        fill="none"
                        stroke="#1E2330"
                        strokeWidth="4"
                      />
                      <circle
                        cx="28"
                        cy="28"
                        r={ringRadius}
                        fill="none"
                        stroke={telemetry.predictionLocked ? "#D91636" : ringColor}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={telemetry.predictionLocked ? ringCircumference : ringOffset}
                        style={{
                          transition: "stroke-dashoffset 280ms ease, stroke 200ms ease",
                        }}
                      />
                    </svg>
                    <span className="absolute flex flex-col items-center leading-none">
                      <span className="font-mono text-xs font-bold tabular-nums text-white">
                        {telemetry.predictionLocked
                          ? "—"
                          : `${telemetry.ballsLeftBeforeLock}b`}
                      </span>
                      <span
                        className={`mt-0.5 font-mono text-[8.5px] font-bold uppercase ${
                          telemetry.predictionLocked
                            ? "text-[#FCA5A5]"
                            : "text-[#F5B700]"
                        }`}
                      >
                        {telemetry.predictionLocked ? "LOCK" : "OPEN"}
                      </span>
                    </span>
                  </div>

                  <div className="grid flex-1 grid-cols-3 gap-2">
                    {PREDICT_BUCKETS.map((bucket) => {
                      const picked = nextPick?.bucket === bucket.value;
                      return (
                        <button
                          key={bucket.value}
                          type="button"
                          onClick={() =>
                            onNavigate({
                              tab: "predict",
                              preselectBucket: bucket.value,
                            })
                          }
                          className={`relative flex flex-col items-center justify-center overflow-hidden rounded-lg border px-1.5 py-2.5 transition hover:border-[#F5B700]/60 hover:bg-[#171B24] cursor-pointer ${
                            picked
                              ? "border-[#F5B700] bg-[#F5B700]/[0.12]"
                              : "border-white/[0.08] bg-[#0B0D12]"
                          }`}
                        >
                          <span
                            className={`absolute top-0 right-0 left-0 h-[2px] ${bucket.bar}`}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-sm font-extrabold tabular-nums text-[#F4F5F7]">
                            {bucket.label}
                          </span>
                          <span className="mt-0.5 font-sans text-[10px] text-[#9CA3AF]">
                            {picked ? "Picked" : bucket.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate({ tab: "predict" })}
                  className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#171B24] px-3 text-xs font-medium text-[#E5E7EB] transition hover:border-[#F5B700]/45 cursor-pointer"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    {topLeader ? (
                      <>
                        <Trophy className="h-3.5 w-3.5 shrink-0 text-[#F5B700]" />
                        <span className="truncate">
                          #1 {topLeader.userName} ({topLeader.points} pts)
                        </span>
                      </>
                    ) : (
                      <span>View Leaderboard</span>
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[#F5B700]">→</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono text-[11px] font-bold tracking-wider text-[#F4F5F7] uppercase">
                  Live Ball Pulse
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate()}
                  className="font-sans text-[11px] font-semibold text-[#22D3EE] transition hover:underline cursor-pointer"
                >
                  Full Ball-by-Ball →
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {telemetry.recentThree.length > 0 ? (
                  telemetry.recentThree.map((ball) => {
                    const tone = getBallTone(ball);
                    return (
                      <div
                        key={`rail-${ball.seq}`}
                        className="flex items-start gap-2.5 rounded-lg border border-white/[0.06] bg-[#0B0D12] px-3 py-2"
                      >
                        <div className="flex shrink-0 flex-col items-center gap-1">
                          <span className="font-mono text-[10px] font-semibold tabular-nums text-[#9CA3AF]">
                            {ball.over}.{ball.ballInOver}
                          </span>
                          <span
                            className={`inline-flex h-6 min-w-6 items-center justify-center rounded-[4px] px-1 font-mono text-[10.5px] tabular-nums ${getBallChipClasses(tone)}`}
                          >
                            {getBallChipLabel(ball)}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-sans text-[11px] font-semibold text-[#F4F5F7]">
                            {ball.bowler} to {ball.batter}
                          </div>
                          <p className="mt-0.5 line-clamp-2 font-sans text-xs leading-snug text-[#9CA3AF]">
                            {ball.commentary
                              ? stripOverPrefix(ball.commentary)
                              : `${pluralize(ball.runs + ball.extras, "run")}.`}
                          </p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-lg border border-white/[0.06] bg-[#0B0D12] px-3 py-4 text-center text-xs text-[#9CA3AF]">
                    Waiting for live deliveries...
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101218] p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-[11px] font-bold tracking-wider text-[#F4F5F7] uppercase">
                    Fan Arena &amp; Ask AI
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate({ tab: "chat", focusChat: true })}
                    className="font-sans text-[11px] font-semibold text-[#22D3EE] transition hover:underline cursor-pointer"
                  >
                    Join Fan Chat →
                  </button>
                </div>

                <div className="mt-2.5 space-y-1.5">
                  {recentChat.length > 0 ? (
                    recentChat.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg border border-white/[0.06] bg-[#0B0D12] px-2.5 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="truncate font-semibold text-[#22D3EE]">
                            {msg.userName}
                          </span>
                          <span className="shrink-0 font-mono tabular-nums text-[#9CA3AF]">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-sans text-xs text-[#F4F5F7]">
                          {msg.text}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-white/[0.12] bg-[#0B0D12] px-3 py-2.5 text-center font-sans text-xs text-[#9CA3AF]">
                      Be the first to react to this over
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 border-t border-white/[0.08] pt-3">
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#9CA3AF] uppercase">
                  <Sparkles className="h-3 w-3 text-[#22D3EE]" />
                  <span>Ask the Match AI</span>
                </div>
                <div className="space-y-1.5">
                  {ASK_STARTERS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onNavigate({ tab: "ask", askPrompt: prompt })}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#171B24] px-3 py-2 text-left font-sans text-xs font-medium text-[#E5E7EB] transition hover:border-[#22D3EE]/50 cursor-pointer"
                    >
                      <span className="truncate">{prompt}</span>
                      <span className="shrink-0 font-mono text-[#22D3EE]">→</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {resultModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Completed match result summary"
        >
          <div className="card-rise w-full max-w-[400px] rounded-xl border border-white/[0.12] bg-[#101218] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-[4px] border border-white/[0.14] bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#9CA3AF] uppercase">
                COMPLETED · RESULT
              </span>
              <button
                type="button"
                onClick={() => setResultModalOpen(false)}
                aria-label="Close match summary"
                className="rounded-lg p-1 text-[#9CA3AF] hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="mt-3 font-display text-xl font-bold text-[#F4F5F7]">
              Classic 5-Over Thriller
            </h3>

            <div className="mt-3 space-y-2 rounded-lg border border-white/[0.08] bg-[#0B0D12] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TeamCrest team="NZ" size="sm" />
                  <span className="text-sm font-semibold text-[#F4F5F7]">
                    New Zealand
                  </span>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[#F4F5F7]">
                  68/3 (5.0)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TeamCrest team="PAK" size="sm" />
                  <span className="text-sm font-semibold text-[#9CA3AF]">
                    Pakistan
                  </span>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[#9CA3AF]">
                  65/4 (5.0)
                </span>
              </div>
            </div>

            <p className="mt-3 text-center text-sm font-semibold text-[#F5B700]">
              New Zealand won by 3 runs
            </p>
            <p className="mt-1 text-center text-xs text-[#9CA3AF]">
              Top scorer: F. Allen 24 (11) · Match archived from the live feed.
            </p>

            <button
              type="button"
              onClick={() => {
                setResultModalOpen(false);
                onNavigate();
              }}
              className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#F5B700] text-xs font-bold text-[#07080B] transition hover:bg-[#FFC928] cursor-pointer"
            >
              <span>Return to Live IND vs AUS</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

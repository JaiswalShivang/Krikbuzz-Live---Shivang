"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Lock, Trophy, X } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { pluralize, safeVibrate } from "@/lib/formatHelpers";
import {
  deriveInningsBattingStats,
  deriveInningsBowlingStats,
  deriveOverSummaries,
} from "@/lib/scorecardStats";
import { hasPredictedOver, useMatchStore } from "@/store/useMatchStore";
import type { PredictionBucket } from "@/types/krikbuzz";

function scoreLocalBucket(
  bucket: PredictionBucket,
  runs: number,
): { readonly label: "EXACT" | "ADJACENT" | "MISS"; readonly points: number } {
  const actualBucket: PredictionBucket =
    runs <= 5 ? "0-5" : runs <= 10 ? "6-10" : "11+";
  if (bucket === actualBucket) {
    return { label: "EXACT", points: 10 };
  }
  const order: readonly PredictionBucket[] = ["0-5", "6-10", "11+"];
  const diff = Math.abs(order.indexOf(bucket) - order.indexOf(actualBucket));
  if (diff === 1) {
    return { label: "ADJACENT", points: 3 };
  }
  return { label: "MISS", points: 0 };
}

const BUCKETS: readonly {
  value: PredictionBucket;
  label: string;
  hint: string;
  topAccent: string;
}[] = [
  { value: "0-5", label: "0–5", hint: "Quiet over", topAccent: "bg-[#22D3EE]" },
  { value: "6-10", label: "6–10", hint: "Steady pace", topAccent: "bg-[#F5B700]" },
  { value: "11+", label: "11+", hint: "Big over", topAccent: "bg-[#FF9F1C]" },
];

function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

interface PredictLeaderboardPanelProps {
  readonly preselectBucket?: {
    readonly bucket: PredictionBucket;
    readonly seq: number;
  } | null;
}

export function PredictLeaderboardPanel({
  preselectBucket = null,
}: PredictLeaderboardPanelProps) {
  const activeMatchId = useMatchStore((state) => state.activeMatchId);
  const scorecard = useMatchStore((state) => state.scorecard);
  const balls = useMatchStore((state) => state.balls);
  const displayedScorecard = useMatchStore((state) => state.displayedScorecard);
  const displayedLastSeq = useMatchStore((state) => state.displayedLastSeq);
  const totalOvers = useMatchStore((state) => state.totalOvers);
  const leaderboard = useMatchStore((state) => state.leaderboard);
  const predictionsByKey = useMatchStore((state) => state.predictionsByKey);
  const user = useMatchStore((state) => state.user);
  const token = useMatchStore((state) => state.token);
  const openAuthModal = useMatchStore((state) => state.openAuthModal);
  const recordPrediction = useMatchStore((state) => state.recordPrediction);

  const visibleBalls = useMemo(() => {
    const tail = balls.at(-1);
    if (!tail || tail.seq <= displayedLastSeq) {
      return balls;
    }
    return balls.filter((b) => b.seq <= displayedLastSeq);
  }, [balls, displayedLastSeq]);

  const activeInnings = scorecard?.currentInnings ?? 1;
  const displayInnings = displayedScorecard?.currentInnings ?? activeInnings;
  const maxOvers = scorecard?.totalOvers ?? totalOvers;
  const currentInningsBalls = visibleBalls.filter((b) => b.innings === displayInnings);
  const currentLegalBalls = currentInningsBalls.filter((b) => b.isLegal).length;
  const currentOver = Math.min(maxOvers - 1, Math.floor(currentLegalBalls / 6));
  const legalInCurrentOver = currentLegalBalls % 6;
  const liveOverBalls = currentInningsBalls.filter((b) => b.over === currentOver);
  const liveOverRuns = liveOverBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const liveOverBucket = getBucketForRuns(liveOverRuns);
  const liveOverPick = hasPredictedOver(predictionsByKey, displayInnings, currentOver);

  const topLeaders = useMemo(() => {
    const batters = deriveInningsBattingStats(
      visibleBalls,
      displayInnings,
      displayedScorecard?.currentBatter ?? null,
    );
    const bowlers = deriveInningsBowlingStats(visibleBalls, displayInnings);
    const topBatter =
      [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] ?? null;
    const bestBowler =
      [...bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] ?? null;
    return { topBatter, bestBowler };
  }, [visibleBalls, displayInnings, displayedScorecard?.currentBatter]);

  const overBreakdown = useMemo(
    () => deriveOverSummaries(visibleBalls, displayInnings, maxOvers),
    [visibleBalls, displayInnings, maxOvers],
  );

  const isOverLocked = (innings: number, over: number): boolean => {
    if (scorecard?.status === "COMPLETED") {
      return true;
    }
    if (innings < activeInnings) {
      return true;
    }
    const innBalls = balls.filter((b) => b.innings === innings);
    if (innBalls.some((b) => b.over === over)) {
      return true;
    }
    const legal = innBalls.filter((b) => b.isLegal).length;
    return legal > over * 6;
  };

  const defaultTarget =
    currentOver + 1 < maxOvers
      ? { innings: activeInnings, over: currentOver + 1 }
      : activeInnings === 1
        ? { innings: 2, over: 0 }
        : { innings: activeInnings, over: currentOver };

  const [selectedTarget, setSelectedTarget] = useState<{
    innings: number;
    over: number;
  } | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>("6-10");

  useEffect(() => {
    if (!preselectBucket) {
      return;
    }
    queueMicrotask(() => {
      setSelectedBucket(preselectBucket.bucket);
    });
  }, [preselectBucket]);
  const [boardView, setBoardView] = useState<"LEADERBOARD" | "MY_PICKS">("LEADERBOARD");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [scoreToast, setScoreToast] = useState<string | null>(null);
  const [flashUserId, setFlashUserId] = useState<string | null>(null);
  const prevPointsRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const myEntry = user
    ? leaderboard.find((entry) => entry.userId === user.id) ?? null
    : null;
  const myPoints = myEntry?.points ?? null;

  useEffect(() => {
    if (!user || myPoints === null) {
      prevPointsRef.current = null;
      return;
    }
    const previous = prevPointsRef.current;
    prevPointsRef.current = myPoints;
    if (previous === null || myPoints <= previous) {
      return;
    }
    const delta = myPoints - previous;
    const hitLabel =
      delta >= 10
        ? "EXACT HIT"
        : delta >= 3
          ? "ADJACENT HIT"
          : "POINTS EARNED";
    if (delta >= 10) {
      safeVibrate([20, 30, 20, 30, 40]);
    }
    const completedOver = Math.max(1, currentOver);
    setScoreToast(`+${delta} PTS · ${hitLabel} · OVER ${completedOver}`);
    setFlashUserId(user.id);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setScoreToast(null);
      setFlashUserId(null);
    }, 3200);
  }, [myPoints, user, currentOver]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const ballsLeftBeforeLock =
    scorecard?.status === "COMPLETED" ? 0 : Math.max(0, 6 - legalInCurrentOver);

  const hasValidSelection =
    selectedTarget !== null && selectedTarget.innings === activeInnings;
  const targetInnings = hasValidSelection
    ? selectedTarget.innings
    : defaultTarget.innings;
  const targetOver = hasValidSelection
    ? selectedTarget.over
    : defaultTarget.over;
  const targetLocked = isOverLocked(targetInnings, targetOver);
  const existingPrediction = hasPredictedOver(
    predictionsByKey,
    targetInnings,
    targetOver,
  );

  const handleSubmit = async () => {
    if (!user || !token) {
      openAuthModal("Sign in to lock in your over prediction");
      return;
    }
    if (targetLocked || existingPrediction || submitting) {
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const response = await apiClient.submitPrediction(
        activeMatchId,
        {
          innings: targetInnings,
          over: targetOver,
          bucket: selectedBucket,
        },
        token,
      );
      recordPrediction(response.prediction);
      setFeedback({
        kind: "success",
        text: `Locked ${response.prediction.bucket} runs for Over ${targetOver + 1}.`,
      });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Could not submit prediction";
      setFeedback({ kind: "error", text: message });
    } finally {
      setSubmitting(false);
    }
  };

  const liveProgressPct = Math.min(100, (liveOverRuns / 15) * 100);
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringRatio = Math.max(0, Math.min(1, ballsLeftBeforeLock / 6));
  const ringOffset = ringCircumference * (1 - ringRatio);
  const ringColor =
    ballsLeftBeforeLock <= 1
      ? "#D91636"
      : ballsLeftBeforeLock <= 3
        ? "#FF9F1C"
        : "#F5B700";

  const myPicksList = useMemo(() => {
    return Object.values(predictionsByKey)
      .sort((a, b) => b.innings - a.innings || b.over - a.over)
      .map((pick) => {
        const overBalls = visibleBalls.filter(
          (b) => b.innings === pick.innings && b.over === pick.over,
        );
        const legalInOver = overBalls.filter((b) => b.isLegal).length;
        const actualRuns = overBalls.reduce(
          (sum, b) => sum + b.runs + b.extras,
          0,
        );
        const isSettled = pick.scored || legalInOver >= 6;
        const computed = isSettled
          ? scoreLocalBucket(pick.bucket, actualRuns)
          : null;
        const finalPoints = pick.points ?? computed?.points ?? null;
        const statusLabel = isSettled
          ? finalPoints === 10
            ? "EXACT"
            : finalPoints === 3
              ? "ADJACENT"
              : "MISS"
          : overBalls.length > 0
            ? "LIVE"
            : "PENDING";
        return {
          pick,
          actualRuns: overBalls.length > 0 ? actualRuns : null,
          isSettled,
          finalPoints,
          statusLabel,
        };
      });
  }, [predictionsByKey, visibleBalls]);

  return (
    <div className="slim-scroll flex flex-col bg-[#101218] pb-[102px] lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pb-0">
      {scoreToast && (
        <div
          className="toast-pop fixed top-16 right-4 z-40 flex items-center gap-2 rounded-full border border-[#F5B700]/40 bg-[#101218]/96 px-4 py-2 text-xs font-semibold tracking-wide text-[#F5B700] shadow-[0_0_24px_-6px_rgba(245,183,0,0.45)] backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#F5B700]" />
          <span>{scoreToast}</span>
          <button
            type="button"
            onClick={() => setScoreToast(null)}
            aria-label="Dismiss score alert"
            className="text-[#9CA3AF] transition hover:text-[#F4F5F7] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="border-b border-white/[0.08] bg-[#0B0D12] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F5B700] animate-pulse" />
            <span className="font-mono text-[10.5px] font-bold tracking-wider uppercase text-[#F4F5F7]">
              Over {currentOver + 1} Live
            </span>
          </div>
          <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[#9CA3AF]">
            <strong className="text-[#F4F5F7]">{liveOverRuns}</strong>{" "}
            {liveOverRuns === 1 ? "run" : "runs"} · {ballsLeftBeforeLock} left
          </span>
        </div>

        <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className={`h-full transition-[width] duration-300 ${
              liveOverBucket === "11+"
                ? "bg-[#FF9F1C]"
                : liveOverBucket === "6-10"
                  ? "bg-[#F5B700]"
                  : "bg-[#22D3EE]"
            }`}
            style={{ width: `${Math.max(4, liveProgressPct)}%` }}
          />
          <span
            className="pointer-events-none absolute top-0 bottom-0 left-[33.3%] w-px bg-[#07080B]"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute top-0 bottom-0 left-[66.6%] w-px bg-[#07080B]"
            aria-hidden="true"
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] font-semibold uppercase tracking-wider">
          <span
            className={
              liveOverBucket === "0-5" ? "text-[#22D3EE]" : "text-[#9CA3AF]"
            }
          >
            0–5
          </span>
          <span
            className={
              liveOverBucket === "6-10" ? "text-[#F5B700]" : "text-[#9CA3AF]"
            }
          >
            6–10
          </span>
          <span
            className={
              liveOverBucket === "11+" ? "text-[#FF9F1C]" : "text-[#9CA3AF]"
            }
          >
            11+
          </span>
          {liveOverPick && (
            <span className="rounded bg-[#F5B700]/16 px-1.5 py-0.5 text-[#F5B700]">
              Your Pick: {liveOverPick.bucket} ·{" "}
              {liveOverPick.bucket === liveOverBucket ? "On Track" : "Live"}
            </span>
          )}
        </div>
      </div>

      <div className="border-b border-white/[0.08] bg-[#101218] px-4 py-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-[11px] font-bold tracking-wider uppercase text-[#F5F7FA]">
              Predict Over {targetOver + 1}
            </h3>
            <p className="mt-0.5 font-mono text-[10px] text-[#9AA7B8]">
              INN {targetInnings} ·{" "}
              {targetLocked
                ? "OVER LOCKED"
                : ballsLeftBeforeLock === 1
                  ? "LOCKING!"
                  : ballsLeftBeforeLock > 0
                    ? `LOCKING IN ${pluralize(ballsLeftBeforeLock, "BALL").toUpperCase()}`
                    : "OPEN"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!targetLocked && ballsLeftBeforeLock > 0 && (
              <div
                role="img"
                className={`relative inline-flex h-[38px] w-[38px] items-center justify-center ${
                  ballsLeftBeforeLock === 1 ? "animate-pulse" : ""
                }`}
                aria-label={`${pluralize(ballsLeftBeforeLock, "ball")} left before lock`}
              >
                <svg viewBox="0 0 38 38" className="h-[38px] w-[38px] -rotate-90">
                  <circle
                    cx="19"
                    cy="19"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="2.8"
                  />
                  <circle
                    cx="19"
                    cy="19"
                    r={ringRadius}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{
                      transition: "stroke-dashoffset 280ms ease, stroke 200ms ease",
                    }}
                  />
                </svg>
                <span className="absolute font-mono text-[10px] font-bold tabular-nums text-[#F5F7FA]">
                  {ballsLeftBeforeLock}b
                </span>
              </div>
            )}

            <span
              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${
                targetLocked
                  ? "border-[#D91636]/55 bg-[#D91636]/18 text-[#FCA5A5]"
                  : "border-[#F5B700]/45 bg-[#F5B700]/14 text-[#F5B700]"
              }`}
            >
              {targetLocked && <Lock className="h-3 w-3" />}
              {targetLocked ? "Locked" : "Open"}
            </span>
          </div>
        </div>

        <div className="relative mb-2.5">
          <div
            className="slim-scroll grid grid-flow-col auto-cols-[minmax(54px,1fr)] gap-1.5 overflow-x-auto sm:grid-flow-row sm:grid-cols-5"
            role="group"
            aria-label="Select over"
          >
            {Array.from({ length: maxOvers }, (_, overIdx) => {
              const locked = isOverLocked(activeInnings, overIdx);
              const isSelected =
                targetInnings === activeInnings && targetOver === overIdx;
              const picked = hasPredictedOver(
                predictionsByKey,
                activeInnings,
                overIdx,
              );
              return (
                <button
                  key={overIdx}
                  type="button"
                  onClick={() => {
                    setSelectedTarget({ innings: activeInnings, over: overIdx });
                    setFeedback(null);
                  }}
                  className={`flex flex-col items-center rounded-lg border py-1.5 text-[10.5px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                    isSelected
                      ? "border-[#F5B700]/65 bg-[#171B24] text-[#F4F5F7]"
                      : locked
                        ? "border-white/[0.05] bg-[#07080B]/60 text-[#9CA3AF]"
                        : "border-white/[0.08] bg-[#0B0D12] text-[#9CA3AF] hover:text-[#F4F5F7]"
                  }`}
                >
                  <span className="font-mono font-bold tabular-nums">
                    Ov {overIdx + 1}
                  </span>
                  <span
                    className={`mt-0.5 text-[9.5px] ${
                      picked ? "font-semibold text-[#F5B700]" : "text-[#9CA3AF]"
                    }`}
                  >
                    {picked ? picked.bucket : locked ? "Lock" : "Open"}
                  </span>
                </button>
              );
            })}
          </div>
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-5 bg-gradient-to-l from-[#101218] to-transparent sm:hidden"
            aria-hidden="true"
          />
        </div>

        <div
          className="mb-3 grid grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Predicted runs bucket"
        >
          {BUCKETS.map((bucket) => {
            const active = selectedBucket === bucket.value;
            return (
              <button
                key={bucket.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={targetLocked || Boolean(existingPrediction)}
                onClick={() => setSelectedBucket(bucket.value)}
                className={`relative flex flex-col items-center justify-center overflow-hidden rounded-lg border px-2 py-3 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B700]/60 ${
                  active
                    ? "border-[#F5B700]/70 bg-[#171B24] text-[#F4F5F7] shadow-[0_0_20px_-8px_rgba(245,183,0,0.35)]"
                    : "border-white/[0.08] bg-[#07080B]/80 text-[#F4F5F7] hover:border-white/22"
                }`}
              >
                <span
                  className={`absolute top-0 right-0 left-0 h-[2.5px] ${bucket.topAccent} ${active ? "opacity-100" : "opacity-40"}`}
                  aria-hidden="true"
                />
                <span className="font-mono text-lg font-extrabold leading-none tabular-nums text-[#F4F5F7]">
                  {bucket.label}
                </span>
                <span className="mt-1 text-[10.5px] text-[#9CA3AF]">
                  {bucket.hint}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={targetLocked || Boolean(existingPrediction) || submitting}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#F5B700] py-2.5 text-xs font-bold tracking-wide text-[#07080B] transition hover:bg-[#FFC928] active:scale-[0.99] disabled:bg-white/[0.06] disabled:text-[#9CA3AF] cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
        >
          {existingPrediction ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#F5B700]" />
              <span>
                Locked {existingPrediction.bucket} for Over {targetOver + 1}
              </span>
            </>
          ) : targetLocked ? (
            <>
              <Lock className="h-3.5 w-3.5" />
              <span>Over already started</span>
            </>
          ) : submitting ? (
            <span>Locking pick...</span>
          ) : (
            <>
              <span>Lock Pick for Over {targetOver + 1}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </button>

        {feedback && (
          <div
            className={`mt-2 rounded-lg px-3 py-1.5 text-xs font-medium ${
              feedback.kind === "success"
                ? "bg-[#F5B700]/14 text-[#F5B700]"
                : "bg-[#D91636]/18 text-[#FCA5A5]"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-[#101218]">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2">
          <div
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07080B] p-0.5"
            role="tablist"
            aria-label="Prediction board views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={boardView === "LEADERBOARD"}
              onClick={() => setBoardView("LEADERBOARD")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase transition cursor-pointer ${
                boardView === "LEADERBOARD"
                  ? "bg-[#171B24] text-[#F5B700]"
                  : "text-[#9CA3AF] hover:text-[#F4F5F7]"
              }`}
            >
              <Trophy className="h-3 w-3 text-[#F5B700]" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={boardView === "MY_PICKS"}
              onClick={() => setBoardView("MY_PICKS")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase transition cursor-pointer ${
                boardView === "MY_PICKS"
                  ? "bg-[#171B24] text-[#F5B700]"
                  : "text-[#9CA3AF] hover:text-[#F4F5F7]"
              }`}
            >
              <span>My Picks ({myPicksList.length})</span>
            </button>
          </div>
          <span className="font-mono text-[10.5px] tabular-nums text-[#9AA7B8]">
            {boardView === "LEADERBOARD"
              ? `${leaderboard.length} ranked`
              : `${myPicksList.filter((item) => item.isSettled).length} scored`}
          </span>
        </div>

        {boardView === "MY_PICKS" ? (
          <div className="slim-scroll flex-1 overflow-y-auto px-4 py-2.5">
            {myPicksList.length === 0 ? (
              <div className="rounded-lg border border-white/[0.08] bg-[#07080B]/80 px-3 py-5 text-center text-xs text-[#9CA3AF]">
                No picks locked yet. Select an open over above to play.
              </div>
            ) : (
              <div className="space-y-2">
                {myPicksList.map((item) => (
                  <div
                    key={`${item.pick.innings}:${item.pick.over}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#07080B]/80 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-bold text-[#F5F7FA]">
                        Over {item.pick.over + 1} · Picked {item.pick.bucket}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-[#9AA7B8]">
                        Inn {item.pick.innings}
                        {item.actualRuns !== null
                          ? ` · Actual ${pluralize(item.actualRuns, "run")}`
                          : " · Waiting"}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-[4px] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        item.statusLabel === "EXACT"
                          ? "bg-[#F5B700] text-[#07080B]"
                          : item.statusLabel === "ADJACENT"
                            ? "bg-[#FF9F1C]/18 text-[#FBBF24]"
                            : item.statusLabel === "MISS"
                              ? "bg-white/[0.08] text-[#9CA3AF]"
                              : "bg-[#22D3EE]/18 text-[#22D3EE]"
                      }`}
                    >
                      {item.isSettled
                        ? `+${item.finalPoints ?? 0} ${item.statusLabel}`
                        : item.statusLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : leaderboard.length === 0 ? (
          <div className="flex flex-1 flex-col gap-2.5 px-4 py-2.5">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[#F5B700]/30 bg-[#F5B700]/[0.08] p-2 text-center">
                <div className="font-mono text-sm font-extrabold tabular-nums text-[#F5B700]">
                  +10
                </div>
                <div className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#F4F5F7]">
                  Exact
                </div>
              </div>
              <div className="rounded-lg border border-[#FF9F1C]/30 bg-[#FF9F1C]/[0.08] p-2 text-center">
                <div className="font-mono text-sm font-extrabold tabular-nums text-[#FF9F1C]">
                  +3
                </div>
                <div className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#F4F5F7]">
                  Adjacent
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.1] bg-[#07080B]/70 p-2 text-center">
                <div className="font-mono text-sm font-extrabold tabular-nums text-[#9CA3AF]">
                  0
                </div>
                <div className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#9CA3AF]">
                  Miss
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/[0.08] bg-[#07080B]/80 px-2.5 py-2">
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Top Batter
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-[#F4F5F7]">
                  {topLeaders.topBatter?.name ?? "—"}
                </div>
                <div className="font-mono text-[11px] font-bold tabular-nums text-[#F5B700]">
                  {topLeaders.topBatter
                    ? `${topLeaders.topBatter.runs} (${topLeaders.topBatter.balls})`
                    : "Waiting"}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#07080B]/80 px-2.5 py-2">
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Best Bowler
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-[#F4F5F7]">
                  {topLeaders.bestBowler?.name ?? "—"}
                </div>
                <div className="font-mono text-[11px] font-bold tabular-nums text-[#22D3EE]">
                  {topLeaders.bestBowler
                    ? `${topLeaders.bestBowler.wickets}/${topLeaders.bestBowler.runs} (${topLeaders.bestBowler.overs})`
                    : "Waiting"}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#07080B]/80 px-2.5 py-2">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                <span>Innings {displayInnings} Over Breakdown</span>
                <span>
                  {overBreakdown.length}/{maxOvers} ov
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: maxOvers }, (_, overIdx) => {
                  const summary = overBreakdown.find((o) => o.over === overIdx);
                  const isLiveOver = overIdx === currentOver && Boolean(summary);
                  const hasWicket = Boolean(summary && summary.wickets > 0);
                  return (
                    <div
                      key={overIdx}
                      className={`rounded-md border px-1.5 py-1 text-center font-mono ${
                        summary
                          ? hasWicket
                            ? "border-[#D91636]/55 bg-[#D91636]/18"
                            : isLiveOver
                              ? "border-[#F5B700]/50 bg-[#F5B700]/12"
                              : summary.runs >= 11
                                ? "border-[#FF9F1C]/45 bg-[#FF9F1C]/10"
                                : "border-white/[0.1] bg-[#171B24]"
                          : "border-white/[0.06] bg-white/[0.02]"
                      }`}
                    >
                      <div className="text-[9px] text-[#9CA3AF]">
                        OV {overIdx + 1}
                      </div>
                      <div className="mt-0.5 text-xs font-bold tabular-nums text-[#F4F5F7]">
                        {summary ? `${summary.runs}` : "—"}
                      </div>
                      <div
                        className={`text-[9px] tabular-nums ${
                          hasWicket ? "text-[#FCA5A5]" : "text-[#9CA3AF]"
                        }`}
                      >
                        {summary ? `${summary.wickets}w` : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="slim-scroll flex-1 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] text-[10.5px] font-semibold uppercase text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-4 py-2 font-medium">Fan</th>
                  <th className="px-4 py-2 text-right font-medium">Exact</th>
                  <th className="px-4 py-2 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {leaderboard.map((entry) => {
                  const isMe = user?.id === entry.userId;
                  const isFlashing = flashUserId === entry.userId;
                  const isFirst = entry.rank === 1;
                  return (
                    <tr
                      key={entry.userId}
                      className={
                        isFlashing
                          ? "row-flash text-[#F4F5F7]"
                          : isMe
                            ? "bg-[#F5B700]/[0.1] text-[#F4F5F7]"
                            : isFirst
                              ? "bg-[#22D3EE]/[0.08] text-[#F4F5F7]"
                              : "text-[#F4F5F7]"
                      }
                    >
                      <td
                        className={`px-4 py-2 font-mono font-bold tabular-nums ${
                          isFirst ? "text-[#FBBF24]" : "text-[#9AA7B8]"
                        }`}
                      >
                        {entry.rank}
                      </td>
                      <td className="px-4 py-2 font-medium">
                        {entry.userName}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-[#F5B700] px-1.5 py-0.5 text-[10px] font-bold text-[#07080B]">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-[#9CA3AF]">
                        {entry.exactHits}/{entry.predictionsScored}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono font-bold tabular-nums ${
                          isMe
                            ? "text-[#F5B700]"
                            : isFirst
                              ? "text-[#22D3EE]"
                              : "text-[#F4F5F7]"
                        }`}
                      >
                        {entry.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

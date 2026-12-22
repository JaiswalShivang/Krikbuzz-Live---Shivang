"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Lock, Trophy, X } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { MATCH_ID } from "@/lib/config";
import {
  deriveInningsBattingStats,
  deriveInningsBowlingStats,
  deriveOverSummaries,
} from "@/lib/scorecardStats";
import { hasPredictedOver, useMatchStore } from "@/store/useMatchStore";
import type { PredictionBucket } from "@/types/krikbuzz";

const BUCKETS: readonly {
  value: PredictionBucket;
  label: string;
  hint: string;
  topAccent: string;
}[] = [
  { value: "0-5", label: "0–5", hint: "Quiet over", topAccent: "bg-sky-400" },
  { value: "6-10", label: "6–10", hint: "Steady pace", topAccent: "bg-[#00E599]" },
  { value: "11+", label: "11+", hint: "Big over", topAccent: "bg-[#F5B800]" },
];

function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function PredictLeaderboardPanel() {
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
    if (
      delta >= 10 &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      const nav = navigator as Navigator & {
        userActivation?: { readonly hasBeenActive: boolean };
      };
      if (!nav.userActivation || nav.userActivation.hasBeenActive) {
        navigator.vibrate([20, 30, 20, 30, 40]);
      }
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
        MATCH_ID,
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

  return (
    <div className="flex flex-col bg-[#0B0E14] pb-20 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pb-0 slim-scroll">
      {scoreToast && (
        <div
          className="toast-pop fixed top-16 right-4 z-40 flex items-center gap-2 rounded-full border border-[#00E599]/35 bg-[#0C1C17]/95 px-4 py-2 text-xs font-semibold tracking-wide text-[#00E599] shadow-[0_0_24px_-6px_rgba(0,229,153,0.45)] backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#F5B800]" />
          <span>{scoreToast}</span>
          <button
            type="button"
            onClick={() => setScoreToast(null)}
            aria-label="Dismiss score alert"
            className="text-zinc-400 transition hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="border-b border-white/[0.08] bg-[#080B10] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00E599] animate-pulse" />
            <span className="font-mono text-[10.5px] font-bold tracking-wider uppercase text-zinc-200">
              Over {currentOver + 1} Live
            </span>
          </div>
          <span className="font-mono text-[10.5px] font-semibold tabular-nums text-zinc-400">
            <strong className="text-white">{liveOverRuns}</strong> runs ·{" "}
            {ballsLeftBeforeLock} left
          </span>
        </div>

        <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className={`h-full transition-[width] duration-300 ${
              liveOverBucket === "11+"
                ? "bg-[#F5B800]"
                : liveOverBucket === "6-10"
                  ? "bg-[#00E599]"
                  : "bg-sky-400"
            }`}
            style={{ width: `${Math.max(4, liveProgressPct)}%` }}
          />
          <span
            className="pointer-events-none absolute top-0 bottom-0 left-[33.3%] w-px bg-black/70"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute top-0 bottom-0 left-[66.6%] w-px bg-black/70"
            aria-hidden="true"
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] font-semibold uppercase tracking-wider">
          <span className={liveOverBucket === "0-5" ? "text-sky-300" : "text-zinc-400"}>
            0–5
          </span>
          <span className={liveOverBucket === "6-10" ? "text-[#00E599]" : "text-zinc-400"}>
            6–10
          </span>
          <span className={liveOverBucket === "11+" ? "text-[#F5B800]" : "text-zinc-400"}>
            11+
          </span>
          {liveOverPick && (
            <span className="rounded bg-[#00E599]/15 px-1.5 py-0.5 text-[#00E599]">
              Your Pick: {liveOverPick.bucket} ·{" "}
              {liveOverPick.bucket === liveOverBucket ? "On Track" : "Live"}
            </span>
          )}
        </div>
      </div>

      <div className="border-b border-white/[0.08] bg-[#0B0E14] px-4 py-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-[11px] font-bold tracking-wider uppercase text-white">
              Predict Over {targetOver + 1}
            </h3>
            <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
              INN {targetInnings} ·{" "}
              {!targetLocked && ballsLeftBeforeLock > 0
                ? `LOCKING IN ${ballsLeftBeforeLock} ${ballsLeftBeforeLock === 1 ? "BALL" : "BALLS"}`
                : targetLocked
                  ? "OVER LOCKED"
                  : "OPEN"}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${
              targetLocked
                ? "border-[#E11D48]/45 bg-[#E11D48]/15 text-rose-300"
                : "border-[#00E599]/35 bg-[#00E599]/12 text-[#00E599]"
            }`}
          >
            {targetLocked && <Lock className="h-3 w-3" />}
            {targetLocked ? "Locked" : "Open"}
          </span>
        </div>

        <div
          className="mb-3 grid grid-cols-5 gap-1.5"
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
                className={`flex flex-col items-center rounded border py-1.5 text-[10.5px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                  isSelected
                    ? "border-white/45 bg-white/[0.1] text-white"
                    : locked
                      ? "border-white/[0.04] bg-white/[0.02] text-zinc-400"
                      : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]"
                }`}
              >
                <span className="font-mono font-bold tabular-nums">
                  Ov {overIdx + 1}
                </span>
                <span
                  className={`mt-0.5 text-[9.5px] ${
                    picked ? "font-semibold text-[#00E599]" : "text-zinc-400"
                  }`}
                >
                  {picked ? picked.bucket : locked ? "Lock" : "Open"}
                </span>
              </button>
            );
          })}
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
                className={`relative flex flex-col items-center justify-center overflow-hidden rounded-lg border px-2 py-3 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50 ${
                  active
                    ? "border-white/45 bg-white/[0.1] text-white shadow-[0_0_20px_-8px_rgba(255,255,255,0.35)]"
                    : "border-white/[0.08] bg-[#080B10] text-zinc-200 hover:border-white/20"
                }`}
              >
                <span
                  className={`absolute top-0 right-0 left-0 h-[2px] ${bucket.topAccent} ${active ? "opacity-100" : "opacity-35"}`}
                  aria-hidden="true"
                />
                <span className="font-mono text-lg font-extrabold leading-none tabular-nums text-white">
                  {bucket.label}
                </span>
                <span className="mt-1 text-[10.5px] text-zinc-400">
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
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white py-2.5 text-xs font-bold tracking-wide text-[#060709] transition hover:bg-zinc-200 disabled:bg-white/[0.06] disabled:text-zinc-400 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {existingPrediction ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#047857]" />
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
            className={`mt-2 rounded px-3 py-1.5 text-xs font-medium ${
              feedback.kind === "success"
                ? "bg-[#00E599]/12 text-[#00E599]"
                : "bg-[#E11D48]/15 text-rose-300"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-[#0B0E14]">
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-3.5 w-3.5 text-[#F5B800]" />
            <h3 className="font-mono text-[11px] font-bold tracking-wider uppercase text-white">
              {leaderboard.length > 0 ? "Leaderboard" : "Scoring & Leaders"}
            </h3>
          </div>
          <span className="font-mono text-[10.5px] tabular-nums text-zinc-400">
            {leaderboard.length} ranked
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="flex flex-1 flex-col gap-3 px-4 py-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded border border-[#00E599]/30 bg-[#00E599]/[0.07] p-2 text-center">
                <div className="font-mono text-sm font-extrabold tabular-nums text-[#00E599]">
                  +10
                </div>
                <div className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase text-zinc-300">
                  Exact
                </div>
              </div>
              <div className="rounded border border-[#F5B800]/30 bg-[#F5B800]/[0.07] p-2 text-center">
                <div className="font-mono text-sm font-extrabold tabular-nums text-[#F5B800]">
                  +3
                </div>
                <div className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase text-zinc-300">
                  Adjacent
                </div>
              </div>
              <div className="rounded border border-white/[0.1] bg-white/[0.03] p-2 text-center">
                <div className="font-mono text-sm font-extrabold tabular-nums text-zinc-300">
                  0
                </div>
                <div className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase text-zinc-400">
                  Miss
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-white/[0.08] bg-[#080B10] px-2.5 py-2">
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  Top Batter
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-white">
                  {topLeaders.topBatter?.name ?? "—"}
                </div>
                <div className="font-mono text-[11px] font-bold tabular-nums text-[#F5B800]">
                  {topLeaders.topBatter
                    ? `${topLeaders.topBatter.runs} (${topLeaders.topBatter.balls})`
                    : "Waiting"}
                </div>
              </div>

              <div className="rounded border border-white/[0.08] bg-[#080B10] px-2.5 py-2">
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  Best Bowler
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-white">
                  {topLeaders.bestBowler?.name ?? "—"}
                </div>
                <div className="font-mono text-[11px] font-bold tabular-nums text-[#60A5FA]">
                  {topLeaders.bestBowler
                    ? `${topLeaders.bestBowler.wickets}/${topLeaders.bestBowler.runs} (${topLeaders.bestBowler.overs})`
                    : "Waiting"}
                </div>
              </div>
            </div>

            <div className="rounded border border-white/[0.08] bg-[#080B10] p-2.5">
              <div className="mb-2 flex items-center justify-between font-mono text-[9.5px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>Innings {displayInnings} Over Breakdown</span>
                <span>{overBreakdown.length}/{maxOvers} ov</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: maxOvers }, (_, overIdx) => {
                  const summary = overBreakdown.find((o) => o.over === overIdx);
                  const isLiveOver = overIdx === currentOver && Boolean(summary);
                  return (
                    <div
                      key={overIdx}
                      className={`rounded border px-1.5 py-1.5 text-center font-mono ${
                        summary
                          ? isLiveOver
                            ? "border-[#00E599]/40 bg-[#00E599]/[0.08]"
                            : summary.runs >= 11
                              ? "border-[#F5B800]/35 bg-[#F5B800]/[0.07]"
                              : "border-white/[0.1] bg-white/[0.04]"
                          : "border-white/[0.06] bg-white/[0.02]"
                      }`}
                    >
                      <div className="text-[9px] text-zinc-400">
                        OV {overIdx + 1}
                      </div>
                      <div className="mt-0.5 text-xs font-bold tabular-nums text-white">
                        {summary ? `${summary.runs}` : "—"}
                      </div>
                      <div className="text-[9px] tabular-nums text-zinc-400">
                        {summary ? `${summary.wickets}w` : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-center text-[11px] text-zinc-400">
              Lock predictions before an over begins to score live and appear on the board.
            </p>
          </div>
        ) : (
          <div className="slim-scroll flex-1 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.05] text-[10.5px] font-semibold uppercase text-zinc-400">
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
                          ? "row-flash text-white"
                          : isMe
                            ? "bg-[#00E599]/[0.08] text-white"
                            : isFirst
                              ? "bg-[#F5B800]/[0.06] text-white"
                              : "text-zinc-200"
                      }
                    >
                      <td
                        className={`px-4 py-2 font-mono font-bold tabular-nums ${
                          isFirst ? "text-[#F5B800]" : "text-zinc-400"
                        }`}
                      >
                        {entry.rank}
                      </td>
                      <td className="px-4 py-2 font-medium">
                        {entry.userName}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-[#00E599]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#00E599]">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-zinc-400">
                        {entry.exactHits}/{entry.predictionsScored}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono font-bold tabular-nums ${
                          isMe
                            ? "text-[#00E599]"
                            : isFirst
                              ? "text-[#F5B800]"
                              : "text-white"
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

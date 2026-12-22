"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Lock, Trophy, X } from "lucide-react";
import { apiClient, ApiError } from "@/lib/apiClient";
import { MATCH_ID } from "@/lib/config";
import { hasPredictedOver, useMatchStore } from "@/store/useMatchStore";
import type { PredictionBucket } from "@/types/krikbuzz";

const BUCKETS: readonly {
  value: PredictionBucket;
  label: string;
  hint: string;
}[] = [
  { value: "0-5", label: "0–5", hint: "Quiet over" },
  { value: "6-10", label: "6–10", hint: "Steady pace" },
  { value: "11+", label: "11+", hint: "Big over" },
];

export function PredictLeaderboardPanel() {
  const scorecard = useMatchStore((state) => state.scorecard);
  const balls = useMatchStore((state) => state.balls);
  const totalOvers = useMatchStore((state) => state.totalOvers);
  const leaderboard = useMatchStore((state) => state.leaderboard);
  const predictionsByKey = useMatchStore((state) => state.predictionsByKey);
  const user = useMatchStore((state) => state.user);
  const token = useMatchStore((state) => state.token);
  const openAuthModal = useMatchStore((state) => state.openAuthModal);
  const recordPrediction = useMatchStore((state) => state.recordPrediction);

  const activeInnings = scorecard?.currentInnings ?? 1;
  const maxOvers = scorecard?.totalOvers ?? totalOvers;
  const currentInningsBalls = balls.filter((b) => b.innings === activeInnings);
  const currentLegalBalls = currentInningsBalls.filter((b) => b.isLegal).length;
  const currentOver = Math.floor(currentLegalBalls / 6);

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
        : { innings: 1, over: 0 };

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
      navigator.vibrate([20, 30, 20, 30, 40]);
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

  const legalInCurrentOver = currentLegalBalls % 6;
  const ballsLeftBeforeLock =
    scorecard?.status === "COMPLETED" ? 0 : 6 - legalInCurrentOver;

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

  return (
    <div className="flex flex-col bg-[#0B0E14] pb-20 lg:h-full lg:min-h-0 lg:pb-0">
      {scoreToast && (
        <div
          className="toast-pop fixed top-16 right-4 z-40 flex items-center gap-2 rounded-full border border-[#00E599]/35 bg-[#0C1C17]/95 px-4 py-2 text-xs font-semibold tracking-wide text-[#00E599] shadow-[0_0_24px_-6px_rgba(0,229,153,0.45)] backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>{scoreToast}</span>
          <button
            type="button"
            onClick={() => setScoreToast(null)}
            aria-label="Dismiss score alert"
            className="text-slate-400 transition hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="border-b border-white/[0.08] bg-[#0B0E14] p-4">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F3F6FA]">
              Predict Next Over
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-slate-400">
              INN <span className="tabular-nums">{targetInnings}</span> · OVER{" "}
              <span className="tabular-nums">{targetOver + 1}</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {!targetLocked &&
              ballsLeftBeforeLock > 0 &&
              targetOver === currentOver + 1 && (
                <span
                  className={`inline-flex items-center border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase tabular-nums ${
                    ballsLeftBeforeLock <= 2
                      ? "countdown-pulse border-[#F5B800]/60 bg-[#F5B800]/12 text-[#F5B800]"
                      : "border-white/[0.1] bg-[#060709] text-slate-300"
                  }`}
                >
                  LOCKING IN {ballsLeftBeforeLock}{" "}
                  {ballsLeftBeforeLock === 1 ? "BALL" : "BALLS"}
                </span>
              )}

            <span
              className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${
                targetLocked
                  ? "border-[#E11D48]/40 bg-[#E11D48]/12 text-rose-400"
                  : "border-[#00E599]/35 bg-[#00E599]/10 text-[#00E599]"
              }`}
            >
              {targetLocked && <Lock className="h-3 w-3" />}
              {targetLocked ? "Locked" : "Open"}
            </span>
          </div>
        </div>
        {!targetLocked &&
          ballsLeftBeforeLock > 0 &&
          targetOver === currentOver + 1 && (
            <div className="mb-3 h-[2px] w-full bg-white/[0.08]">
              <div
                className="h-full bg-[#F5B800] transition-[width] duration-300"
                style={{ width: `${(ballsLeftBeforeLock / 6) * 100}%` }}
              />
            </div>
          )}

        <div
          className="mb-3.5 grid grid-cols-5 gap-1.5"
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
                className={`flex flex-col items-center rounded-lg border py-1.5 text-[11px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                  isSelected
                    ? "border-white/25 bg-white/[0.09] text-[#F3F6FA]"
                    : locked
                      ? "border-transparent bg-white/[0.02] text-slate-400"
                      : "border-white/[0.05] bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]"
                }`}
              >
                <span className="font-medium">
                  Ov{" "}
                  <span className="font-mono tabular-nums">{overIdx + 1}</span>
                </span>
                <span
                  className={`mt-0.5 text-[10px] ${
                    picked
                      ? "font-medium text-[#00E599]"
                      : locked
                        ? "text-slate-400"
                        : "text-slate-400"
                  }`}
                >
                  {picked ? picked.bucket : locked ? "Locked" : "Open"}
                </span>
              </button>
            );
          })}
        </div>

        <div
          className="mb-3.5 grid grid-cols-3 gap-2"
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
                className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3.5 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00E599]/60 ${
                  active
                    ? "border-[#00E599]/50 bg-[#00E599]/[0.09] text-[#F3F6FA] shadow-[0_0_24px_-8px_rgba(0,229,153,0.45)]"
                    : "border-white/[0.06] bg-white/[0.03] text-slate-200 hover:border-white/[0.14] hover:bg-white/[0.05]"
                }`}
              >
                <span
                  className={`font-mono text-xl font-bold leading-none tabular-nums ${
                    active ? "text-[#00E599]" : "text-[#F3F6FA]"
                  }`}
                >
                  {bucket.label}
                </span>
                <span className="mt-1.5 text-[11px] text-slate-400">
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
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#00E599] py-2.5 text-sm font-semibold text-[#052016] transition hover:bg-[#19EB9F] disabled:bg-white/[0.05] disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E599]/60"
        >
          {existingPrediction ? (
            <>
              <Check className="h-4 w-4" />
              <span>
                Picked {existingPrediction.bucket} runs for Over{" "}
                {targetOver + 1}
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
            <span>
              Lock Pick (Over {targetOver + 1})
            </span>
          )}
        </button>

        <p className="mt-2.5 text-center text-xs text-slate-400">
          Exact match{" "}
          <span className="font-mono tabular-nums text-slate-400">10</span> pts
          · Adjacent{" "}
          <span className="font-mono tabular-nums text-slate-400">3</span> pts ·
          Miss <span className="font-mono tabular-nums text-slate-400">0</span>{" "}
          pts
        </p>

        {feedback && (
          <div
            className={`mt-2.5 rounded-lg px-3 py-2 text-xs font-medium ${
              feedback.kind === "success"
                ? "bg-[#00E599]/12 text-[#00E599]"
                : "bg-rose-500/12 text-rose-300"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B0E14]">
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#F5B800]" />
            <h3 className="font-mono text-xs font-semibold tracking-wider uppercase text-[#F3F6FA]">
              Leaderboard
            </h3>
          </div>
          <span className="text-xs text-zinc-400">
            <span className="font-mono tabular-nums">{leaderboard.length}</span>{" "}
            ranked
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-8 text-center">
            <p className="max-w-[260px] text-sm text-zinc-300">
              Lock a pick for the next over to appear on the live leaderboard.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase">
              <span className="border border-[#00E599]/35 bg-[#00E599]/10 px-2 py-0.5 text-[#00E599]">
                +10 Exact
              </span>
              <span className="border border-[#F5B800]/35 bg-[#F5B800]/10 px-2 py-0.5 text-[#F5B800]">
                +3 Adjacent
              </span>
              <span className="border border-white/[0.12] bg-white/[0.03] px-2 py-0.5 text-zinc-400">
                0 Miss
              </span>
            </div>
          </div>
        ) : (
          <div className="slim-scroll flex-1 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.05] text-[11px] font-medium text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">#</th>
                  <th className="px-4 py-2.5 font-medium">Fan</th>
                  <th className="px-4 py-2.5 text-right font-medium">Exact</th>
                  <th className="px-4 py-2.5 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {leaderboard.map((entry) => {
                  const isMe = user?.id === entry.userId;
                  const isFlashing = flashUserId === entry.userId;
                  return (
                    <tr
                      key={entry.userId}
                      className={
                        isFlashing
                          ? "row-flash text-[#F3F6FA]"
                          : isMe
                            ? "bg-[#00E599]/[0.08] text-[#F3F6FA]"
                            : "text-slate-200"
                      }
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold tabular-nums text-slate-400">
                        {entry.rank}
                      </td>
                      <td className="px-4 py-2.5 font-medium">
                        {entry.userName}
                        {isMe && (
                          <span className="ml-2 rounded-full bg-[#00E599]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#00E599]">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {entry.exactHits}/{entry.predictionsScored}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                          isMe ? "text-[#00E599]" : "text-[#F3F6FA]"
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

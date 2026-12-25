"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  HawkEyeEngine,
  type KineticTakeover,
} from "@/components/stage/hawkEyeEngine";
import { safeVibrate } from "@/lib/formatHelpers";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord } from "@/types/krikbuzz";

interface LiveMatchStageProps {
  readonly variant: "desktop" | "mobile";
  readonly isSpeaking: boolean;
}

interface FloatingReaction {
  readonly id: number;
  readonly emoji: string;
  readonly rightOffset: number;
}

function triggerHaptic(ball: BallRecord): void {
  if (ball.isWicket) {
    safeVibrate([60, 40, 90]);
  } else if (ball.runs === 4 || ball.runs === 6) {
    safeVibrate([15, 40, 15]);
  }
}

function LiveMatchStageInner({ variant, isSpeaking }: LiveMatchStageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HawkEyeEngine | null>(null);
  const lastSeqRef = useRef<number>(0);
  const reactionIdRef = useRef<number>(0);

  const [matchesDesktop, setMatchesDesktop] = useState<boolean | null>(null);
  const [takeover, setTakeover] = useState<KineticTakeover | null>(null);
  const [, setTelemetryLabel] = useState<string | null>(null);
  const [, setReactions] = useState<readonly FloatingReaction[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setMatchesDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const isDesktop = variant === "desktop";
  const isViewportActive =
    matchesDesktop !== null && (isDesktop ? matchesDesktop : !matchesDesktop);
  const shouldRunEngine = isViewportActive;

  const spawnReaction = useCallback(
    (emoji: string) => {
      if (reducedMotion) {
        return;
      }
      reactionIdRef.current += 1;
      const id = reactionIdRef.current;
      const rightOffset = 14 + ((id * 17) % 48);
      setReactions((prev) => [...prev.slice(-11), { id, emoji, rightOffset }]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== id));
      }, 1950);
    },
    [reducedMotion],
  );

  useEffect(() => {
    if (!shouldRunEngine || !canvasRef.current) {
      return;
    }

    const store = useMatchStore.getState();
    const syncHold = () => {
      useMatchStore
        .getState()
        .setRevealHoldActive(!document.hidden && !reducedMotion);
    };

    const engine = new HawkEyeEngine(canvasRef.current, {
      onTakeover: (next) => setTakeover(next),
      onTelemetryLabel: (label) => setTelemetryLabel(label),
      onBallReveal: (seq) => useMatchStore.getState().revealBall(seq),
    });
    engineRef.current = engine;
    engine.setReducedMotion(reducedMotion);
    engine.setTeams(
      store.scorecard?.battingTeam ?? store.teamA,
      store.scorecard?.bowlingTeam ?? store.teamB,
    );
    const latestInitial = store.balls.at(-1);
    if (latestInitial) {
      lastSeqRef.current = latestInitial.seq;
      engine.triggerBall(latestInitial, true);
    }

    syncHold();
    document.addEventListener("visibilitychange", syncHold);

    const unsubscribe = useMatchStore.subscribe((state, prevState) => {
      const nextBall = state.balls.at(-1);
      const prevBall = prevState.balls.at(-1);

      if (state.activeMatchId !== prevState.activeMatchId) {
        lastSeqRef.current = 0;
        engine.resetSequence();
      }

      const nextBat = state.scorecard?.battingTeam ?? state.teamA;
      const nextBowl = state.scorecard?.bowlingTeam ?? state.teamB;
      const prevBat = prevState.scorecard?.battingTeam ?? prevState.teamA;
      const prevBowl = prevState.scorecard?.bowlingTeam ?? prevState.teamB;
      if (nextBat !== prevBat || nextBowl !== prevBowl) {
        engine.setTeams(nextBat, nextBowl);
      }

      if (!nextBall || state.lastSeq === 0) {
        if (state.lastSeq === 0 && lastSeqRef.current !== 0) {
          lastSeqRef.current = 0;
          engine.resetSequence();
        }
        return;
      }

      if (nextBall.seq > lastSeqRef.current) {
        const isInitialHydration =
          lastSeqRef.current === 0 && state.balls.length > 1;
        lastSeqRef.current = nextBall.seq;
        engine.triggerBall(nextBall, isInitialHydration);
        if (!isInitialHydration) {
          triggerHaptic(nextBall);
          if (nextBall.isWicket) {
            spawnReaction("🎯");
          } else if (nextBall.runs === 6) {
            spawnReaction("💥");
          } else if (nextBall.runs === 4) {
            spawnReaction("🔥");
          }
        }
        return;
      }

      if (
        nextBall.commentary &&
        nextBall.commentary !== prevBall?.commentary
      ) {
        engine.updateBallCommentary(nextBall.seq, nextBall.commentary);
      }
    });

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", syncHold);
      useMatchStore.getState().setRevealHoldActive(false);
      engine.destroy();
      engineRef.current = null;
    };
  }, [shouldRunEngine, reducedMotion, spawnReaction]);

  const containerShakeClass =
    takeover?.kind === "WICKET" || takeover?.kind === "SIX"
      ? "micro-shake"
      : "";

  return (
    <section
      aria-label="Live stadium arena"
      className={`relative w-full overflow-hidden border-b border-white/[0.08] bg-[#080E18] ${containerShakeClass}`}
    >
      <div
        className={`relative w-full bg-[#080E18] ${
          isDesktop ? "h-[clamp(320px,44vh,460px)]" : "aspect-[16/10]"
        }`}
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label="Broadcast night stadium pitch tracking arena"
        />

        {isSpeaking && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex items-center justify-end">
            <span className="rounded-[4px] border border-[#22D3EE]/45 bg-[#22D3EE]/14 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider uppercase text-[#22D3EE] backdrop-blur-md">
              ON AIR
            </span>
          </div>
        )}

          {takeover && (
            <div
              key={takeover.id}
              className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
            >
              {takeover.kind === "WICKET" && (
                <div className="kinetic-wicket-flash absolute inset-0 bg-[#D91636]/35" />
              )}
              {takeover.kind === "SIX" && (
                <div className="floodlight-sweep absolute -inset-y-10 w-1/2 bg-gradient-to-r from-transparent via-[#F5B700]/30 to-transparent" />
              )}
              {takeover.kind === "FOUR" && (
                <div className="speed-line-slice absolute right-0 bottom-0 left-0 h-0.5 bg-gradient-to-r from-transparent via-[#22D3EE] to-transparent" />
              )}

              <div className="absolute inset-x-0 bottom-0 flex min-h-[60px] max-h-[34%] items-end bg-gradient-to-t from-[#07080B]/96 via-[#07080B]/84 to-transparent px-3 pt-4 pb-2 pr-30 sm:min-h-[72px] sm:items-center sm:px-4 sm:pt-4 sm:pb-2.5 sm:pr-36">
                <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex min-w-0 items-center gap-2 sm:hidden">
                    {takeover.metric && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold tracking-[0.14em] uppercase ${
                          takeover.kind === "WICKET"
                            ? "bg-[#D91636] text-white"
                            : takeover.kind === "FOUR"
                              ? "bg-[#22D3EE] text-[#07080B]"
                              : "bg-[#F5B700] text-[#07080B]"
                        }`}
                      >
                        {takeover.metric}
                      </span>
                    )}
                    <div
                      className={`truncate font-display text-xl font-extrabold italic leading-none tracking-tight uppercase ${
                        takeover.kind === "WICKET"
                          ? "text-white drop-shadow-[0_2px_18px_rgba(217,22,54,0.85)]"
                          : takeover.kind === "OVER"
                            ? "text-[#F4F5F7]"
                            : takeover.kind === "FOUR"
                              ? "text-[#22D3EE] drop-shadow-[0_2px_18px_rgba(34,211,238,0.55)]"
                              : "text-[#F5B700] drop-shadow-[0_2px_18px_rgba(245,183,0,0.55)]"
                      }`}
                    >
                      {takeover.headline}
                    </div>
                  </div>
                  <div className="truncate font-mono text-[10px] font-semibold tracking-wide text-[#F4F5F7] sm:hidden">
                    {takeover.subline}
                  </div>

                  {takeover.metric && (
                    <span
                      className={`hidden shrink-0 rounded px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-[0.18em] uppercase sm:inline ${
                        takeover.kind === "WICKET"
                          ? "bg-[#D91636] text-white"
                          : takeover.kind === "FOUR"
                            ? "bg-[#22D3EE] text-[#07080B]"
                            : "bg-[#F5B700] text-[#07080B]"
                      }`}
                    >
                      {takeover.metric}
                    </span>
                  )}
                  <div className="hidden min-w-0 sm:block">
                    <div
                      className={`whitespace-nowrap font-display text-4xl font-extrabold italic leading-none tracking-tight uppercase ${
                        takeover.kind === "WICKET"
                          ? "text-white drop-shadow-[0_2px_18px_rgba(217,22,54,0.85)]"
                          : takeover.kind === "OVER"
                            ? "text-[#F4F5F7]"
                            : takeover.kind === "FOUR"
                              ? "text-[#22D3EE] drop-shadow-[0_2px_18px_rgba(34,211,238,0.55)]"
                              : "text-[#F5B700] drop-shadow-[0_2px_18px_rgba(245,183,0,0.55)]"
                      }`}
                    >
                      {takeover.headline}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs font-semibold tracking-wide text-[#F4F5F7]">
                      {takeover.subline}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
    </section>
  );
}

export const LiveMatchStage = memo(LiveMatchStageInner);

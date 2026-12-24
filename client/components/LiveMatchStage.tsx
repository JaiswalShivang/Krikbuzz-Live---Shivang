"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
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

type PreviewChip = "4" | "6" | "W" | "1";

interface FloatingReaction {
  readonly id: number;
  readonly emoji: string;
  readonly rightOffset: number;
}

const REACTIONS: readonly { emoji: string; label: string }[] = [
  { emoji: "🔥", label: "React with fire" },
  { emoji: "💥", label: "React with boom" },
  { emoji: "🎯", label: "React with bullseye" },
  { emoji: "👏", label: "React with applause" },
];

function buildPreviewBall(
  chip: PreviewChip,
  base: BallRecord | null,
  seq: number,
): BallRecord {
  const runs = chip === "6" ? 6 : chip === "4" ? 4 : chip === "1" ? 1 : 0;
  const commentary =
    chip === "6"
      ? "Smashed over deep mid-wicket into the stands"
      : chip === "4"
        ? "Cracked through cover past the diving fielder"
        : chip === "W"
          ? "Yorker crashes straight into the middle stump"
          : "Pushed cleanly into the cover gap for one";
  return {
    id: `preview-${chip}-${seq}`,
    matchId: base?.matchId ?? "demo",
    seq,
    innings: base?.innings ?? 1,
    over: base?.over ?? 2,
    ballInOver: base?.ballInOver ?? 4,
    isLegal: true,
    runs,
    extras: 0,
    extraType: null,
    isWicket: chip === "W",
    wicketType: chip === "W" ? "bowled" : null,
    batter: base?.batter ?? "S. Smith",
    bowler: base?.bowler ?? "K. Yadav",
    commentary,
    createdAt: new Date().toISOString(),
  };
}

function triggerHaptic(ball: BallRecord): void {
  if (ball.isWicket) {
    safeVibrate([60, 40, 90]);
  } else if (ball.runs === 4 || ball.runs === 6) {
    safeVibrate([15, 40, 15]);
  }
}

function LiveMatchStageInner({ variant, isSpeaking }: LiveMatchStageProps) {
  const battingTeam = useMatchStore(
    (state) => state.displayedScorecard?.battingTeam ?? state.teamA,
  );
  const scoreRuns = useMatchStore((state) => state.displayedScorecard?.runs ?? 0);
  const scoreWickets = useMatchStore((state) => state.displayedScorecard?.wickets ?? 0);

  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HawkEyeEngine | null>(null);
  const previewSeqRef = useRef<number>(800000);
  const lastSeqRef = useRef<number>(0);
  const reactionIdRef = useRef<number>(0);
  const previewChipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [mobileOpen, setMobileOpen] = useState(true);
  const [matchesDesktop, setMatchesDesktop] = useState<boolean | null>(null);
  const [takeover, setTakeover] = useState<KineticTakeover | null>(null);
  const [telemetryLabel, setTelemetryLabel] = useState<string | null>(null);
  const [reactions, setReactions] = useState<readonly FloatingReaction[]>([]);
  const [activePreviewChip, setActivePreviewChip] = useState<PreviewChip | null>(
    null,
  );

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
  const showCanvas = isDesktop || mobileOpen;
  const shouldRunEngine = showCanvas && isViewportActive;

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
      if (previewChipTimerRef.current) {
        clearTimeout(previewChipTimerRef.current);
        previewChipTimerRef.current = null;
      }
    };
  }, [shouldRunEngine, reducedMotion, spawnReaction]);

  const handlePreview = useCallback(
    (chip: PreviewChip) => {
      const engine = engineRef.current;
      if (!engine) {
        return;
      }
      previewSeqRef.current += 1;
      const latestBall = useMatchStore.getState().balls.at(-1) ?? null;
      const previewBall = buildPreviewBall(
        chip,
        latestBall,
        previewSeqRef.current,
      );
      setActivePreviewChip(chip);
      if (previewChipTimerRef.current) {
        clearTimeout(previewChipTimerRef.current);
      }
      previewChipTimerRef.current = setTimeout(() => {
        setActivePreviewChip(null);
      }, 1700);
      engine.triggerBall(previewBall, false, true);
      if (chip === "6") spawnReaction("💥");
      if (chip === "4") spawnReaction("🔥");
      if (chip === "W") spawnReaction("🎯");
    },
    [spawnReaction],
  );

  const containerShakeClass =
    takeover?.kind === "WICKET" || takeover?.kind === "SIX"
      ? "micro-shake"
      : "";

  const latestBallForMobile = useMatchStore((state) => {
    if (mobileOpen) {
      return null;
    }
    return (
      state.balls.find((entry) => entry.seq === state.displayedLastSeq) ??
      state.balls.at(-1) ??
      null
    );
  });
  const mobileSummary = latestBallForMobile
    ? `${latestBallForMobile.isWicket ? "WICKET" : latestBallForMobile.runs === 6 ? "SIX" : latestBallForMobile.runs === 4 ? "FOUR" : `${latestBallForMobile.runs + latestBallForMobile.extras}R`} · ${latestBallForMobile.batter}`
    : `${battingTeam} ${scoreRuns}/${scoreWickets}`;

  return (
    <section
      aria-label="Live stadium arena"
      className={`relative w-full overflow-hidden border-b border-white/[0.08] bg-[#080E18] ${containerShakeClass}`}
    >
      {!showCanvas && (
        <div className="flex items-center justify-between px-3 py-2">
          <span className="font-mono text-[11px] font-semibold text-[#F5F7FA]">
            {mobileSummary}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={false}
            aria-label="Expand stadium arena"
            className="inline-flex h-6 items-center gap-1 rounded border border-white/[0.15] bg-[#101218] px-2 font-mono text-[10px] text-[#F4F5F7] cursor-pointer"
          >
            <span>Show</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      )}

      {showCanvas && (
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

          <div className="absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex items-center rounded-lg border border-white/[0.14] bg-[#06080D]/72 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase text-white backdrop-blur-md">
                Live Pitch
              </span>

              {telemetryLabel && (
                <span className="hidden truncate rounded-md border border-white/[0.08] bg-[#06080D]/68 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider uppercase text-zinc-300 backdrop-blur-md sm:inline">
                  {telemetryLabel}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {isSpeaking && (
                <span className="hidden rounded-[4px] border border-[#22D3EE]/45 bg-[#22D3EE]/14 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider uppercase text-[#22D3EE] backdrop-blur-md sm:inline">
                  ON AIR
                </span>
              )}
              <div className="flex items-center gap-1" role="group" aria-label="Preview event">
                {(["4", "6", "W", "1"] as const).map((chip) => {
                  const isHighlighted = activePreviewChip === chip;
                  const activeCls =
                    chip === "W"
                      ? "border-[#F43F5E] bg-[#D91636] text-white"
                      : chip === "4"
                        ? "border-[#22D3EE] bg-[#22D3EE]/25 text-[#22D3EE]"
                        : "border-[#F5B700] bg-[#F5B700] text-[#07080B]";
                  const ariaLabel =
                    chip === "W"
                      ? "Simulate Wicket"
                      : chip === "1"
                        ? "Simulate 1 Run"
                        : `Simulate ${chip} Runs`;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handlePreview(chip)}
                      title={ariaLabel}
                      aria-label={ariaLabel}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-[10px] font-bold backdrop-blur-md transition cursor-pointer ${
                        isHighlighted
                          ? activeCls
                          : "border-white/[0.15] bg-[#06080D]/72 text-zinc-200 hover:border-white/35 hover:text-white"
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>

              {!isDesktop && (
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-expanded={true}
                  aria-label="Collapse stadium arena"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/[0.15] bg-[#06080D]/72 text-zinc-200 backdrop-blur-md cursor-pointer"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div
            className="pointer-events-none absolute right-2 bottom-12 z-10 h-44 w-20 overflow-hidden"
            aria-hidden="true"
          >
            {reactions.map((item) => (
              <span
                key={item.id}
                className="float-reaction absolute bottom-0 text-lg drop-shadow"
                style={{ right: `${item.rightOffset}px` }}
              >
                {item.emoji}
              </span>
            ))}
          </div>

          <div className="absolute right-2.5 bottom-2.5 z-20 flex items-center gap-1 rounded-full border border-white/[0.12] bg-[#06080D]/76 p-1 backdrop-blur-md">
            {REACTIONS.map((item) => (
              <button
                key={item.emoji}
                type="button"
                aria-label={item.label}
                onClick={() => spawnReaction(item.emoji)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs transition hover:scale-115 hover:bg-white/[0.12] active:scale-95 cursor-pointer"
              >
                {item.emoji}
              </button>
            ))}
          </div>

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
      )}
    </section>
  );
}

export const LiveMatchStage = memo(LiveMatchStageInner);

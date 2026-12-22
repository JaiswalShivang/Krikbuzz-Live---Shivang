"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  HawkEyeEngine,
  type KineticTakeover,
} from "@/components/stage/hawkEyeEngine";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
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
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  const nav = navigator as Navigator & {
    userActivation?: { readonly hasBeenActive: boolean };
  };
  if (nav.userActivation && !nav.userActivation.hasBeenActive) {
    return;
  }
  if (ball.isWicket) {
    navigator.vibrate([60, 40, 90]);
  } else if (ball.runs === 4 || ball.runs === 6) {
    navigator.vibrate([15, 40, 15]);
  }
}

export function LiveMatchStage({ variant, isSpeaking }: LiveMatchStageProps) {
  const view = useActiveMatchView();
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HawkEyeEngine | null>(null);
  const previewSeqRef = useRef<number>(800000);
  const lastMatchIdRef = useRef<string>(view.meta.id);
  const lastSeqRef = useRef<number>(0);
  const reactionIdRef = useRef<number>(0);

  const [mobileOpen, setMobileOpen] = useState(true);
  const [takeover, setTakeover] = useState<KineticTakeover | null>(null);
  const [telemetryLabel, setTelemetryLabel] = useState<string | null>(null);
  const [reactions, setReactions] = useState<readonly FloatingReaction[]>([]);
  const [activePreviewChip, setActivePreviewChip] = useState<PreviewChip | null>(
    null,
  );
  const previewChipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDesktop = variant === "desktop";
  const showCanvas = isDesktop || mobileOpen;

  const latestBall =
    view.balls.length > 0 ? view.balls[view.balls.length - 1]! : null;
  const battingTeam = view.scorecard?.battingTeam ?? view.teamA;
  const bowlingTeam = view.scorecard?.bowlingTeam ?? view.teamB;
  const scoreText = view.scorecard
    ? `${view.scorecard.runs}/${view.scorecard.wickets}`
    : "0/0";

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
    if (!showCanvas || !canvasRef.current) {
      return;
    }

    const engine = new HawkEyeEngine(canvasRef.current, {
      onTakeover: (next) => setTakeover(next),
      onTelemetryLabel: (label) => setTelemetryLabel(label),
    });
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
      if (previewChipTimerRef.current) {
        clearTimeout(previewChipTimerRef.current);
      }
    };
  }, [showCanvas]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    if (lastMatchIdRef.current !== view.meta.id) {
      lastMatchIdRef.current = view.meta.id;
      lastSeqRef.current = 0;
      engine.resetSequence();
    }
    engine.setMatchContext(battingTeam, bowlingTeam, view.balls);
  }, [view.meta.id, battingTeam, bowlingTeam, view.balls]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    if (view.balls.length === 0) {
      lastSeqRef.current = 0;
      engine.resetSequence();
      return;
    }

    const latest = view.balls[view.balls.length - 1]!;
    if (latest.seq <= lastSeqRef.current) {
      return;
    }
    const isInitialHydration = lastSeqRef.current === 0 && view.balls.length > 1;
    lastSeqRef.current = latest.seq;
    engine.enqueueBall(latest, isInitialHydration);
    if (!isInitialHydration) {
      triggerHaptic(latest);
      if (latest.isWicket) {
        spawnReaction("🎯");
      } else if (latest.runs === 6) {
        spawnReaction("💥");
      } else if (latest.runs === 4) {
        spawnReaction("🔥");
      }
    }
  }, [view.balls, spawnReaction]);

  const handlePreview = (chip: PreviewChip) => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    previewSeqRef.current += 1;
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
    }, 1800);
    engine.enqueueBall(previewBall, false);
    if (chip === "6") spawnReaction("💥");
    if (chip === "4") spawnReaction("🔥");
    if (chip === "W") spawnReaction("🎯");
  };

  const containerShakeClass =
    takeover?.kind === "WICKET" || takeover?.kind === "SIX"
      ? "micro-shake"
      : "";

  const mobileSummary = latestBall
    ? `${latestBall.isWicket ? "WICKET" : latestBall.runs === 6 ? "SIX" : latestBall.runs === 4 ? "FOUR" : `${latestBall.runs + latestBall.extras}R`} · ${latestBall.batter}`
    : `${battingTeam} ${scoreText}`;

  return (
    <section
      aria-label="Live stadium arena"
      className={`relative w-full overflow-hidden border-b border-white/[0.08] bg-[#05080D] ${containerShakeClass}`}
    >
      {!showCanvas && (
        <div className="flex items-center justify-between px-3 py-2">
          <span className="font-mono text-[11px] font-semibold text-zinc-200">
            {mobileSummary}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={false}
            aria-label="Expand stadium arena"
            className="inline-flex h-6 items-center gap-1 rounded border border-white/[0.15] bg-[#0B0E14] px-2 font-mono text-[10px] text-zinc-200 cursor-pointer"
          >
            <span>Show</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      )}

      {showCanvas && (
        <div
          className={`relative w-full bg-[#05080D] ${
            isDesktop ? "h-[345px] xl:h-[365px]" : "aspect-[16/10]"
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
                <span className="hidden rounded border border-[#00E599]/35 bg-[#00E599]/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider uppercase text-[#00E599] backdrop-blur-md sm:inline">
                  ON AIR
                </span>
              )}
              <div className="flex items-center gap-1" role="group" aria-label="Preview event">
                {(["4", "6", "W", "1"] as const).map((chip) => {
                  const isHighlighted = activePreviewChip === chip;
                  const activeCls =
                    chip === "W"
                      ? "border-[#E11D48] bg-[#E11D48] text-white"
                      : chip === "1"
                        ? "border-[#00E599] bg-[#00E599] text-[#060709]"
                        : "border-[#F5B800] bg-[#F5B800] text-[#060709]";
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
                <div className="kinetic-wicket-flash absolute inset-0 bg-[#E11D48]/35" />
              )}
              {takeover.kind === "SIX" && (
                <div className="floodlight-sweep absolute -inset-y-10 w-1/2 bg-gradient-to-r from-transparent via-[#F5B800]/26 to-transparent" />
              )}
              {takeover.kind === "FOUR" && (
                <div className="speed-line-slice absolute right-0 bottom-0 left-0 h-0.5 bg-gradient-to-r from-transparent via-[#F5B800] to-transparent" />
              )}

              <div className="absolute inset-x-0 bottom-0 flex min-h-[62px] max-h-[34%] items-center bg-gradient-to-t from-[#05080D]/95 via-[#05080D]/80 to-transparent px-3 pt-3 pb-2 pr-32 sm:min-h-[78px] sm:px-4 sm:pt-5 sm:pb-3 sm:pr-36">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  {takeover.metric && (
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 font-mono text-[9.5px] font-extrabold tracking-[0.16em] uppercase sm:px-2.5 sm:text-[10px] sm:tracking-[0.18em] ${
                        takeover.kind === "WICKET"
                          ? "bg-[#E11D48] text-white"
                          : "bg-[#F5B800] text-[#060709]"
                      }`}
                    >
                      {takeover.metric}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div
                      className={`whitespace-nowrap font-display text-2xl font-extrabold italic leading-none tracking-tight uppercase sm:text-4xl ${
                        takeover.kind === "WICKET"
                          ? "text-white drop-shadow-[0_2px_18px_rgba(225,29,72,0.85)]"
                          : takeover.kind === "OVER"
                            ? "text-white"
                            : "text-[#F5B800] drop-shadow-[0_2px_18px_rgba(245,184,0,0.6)]"
                      }`}
                    >
                      {takeover.headline}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] font-semibold tracking-wide text-zinc-200 sm:text-xs">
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

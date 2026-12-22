"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  HawkEyeEngine,
  type HawkEyeMode,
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

  const [mode, setMode] = useState<HawkEyeMode>("pitch");
  const [mobileOpen, setMobileOpen] = useState(true);
  const [takeover, setTakeover] = useState<KineticTakeover | null>(null);
  const [telemetryLabel, setTelemetryLabel] = useState<string | null>(null);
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
    engineRef.current?.setMode(mode);
  }, [mode]);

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
    }
  }, [view.balls]);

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
      aria-label="Hawk-Eye telemetry stage"
      className={`relative w-full overflow-hidden border-b border-white/[0.08] bg-[#060709] ${containerShakeClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B0E14] px-3 py-1.5 sm:px-4">
        <div className="flex items-center gap-2">
          <div
            className="inline-flex border border-white/[0.1] bg-[#060709] p-0.5"
            role="tablist"
            aria-label="Stage telemetry mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "pitch"}
              onClick={() => setMode("pitch")}
              className={`px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase transition-colors cursor-pointer ${
                mode === "pitch"
                  ? "bg-white text-[#060709]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              PITCH MAP
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "wagon"}
              onClick={() => setMode("wagon")}
              className={`px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase transition-colors cursor-pointer ${
                mode === "wagon"
                  ? "bg-white text-[#060709]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              WAGON WHEEL
            </button>
          </div>

          {telemetryLabel && (
            <span className="hidden font-mono text-[10px] tracking-wider uppercase text-slate-400 sm:inline">
              {telemetryLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isSpeaking && (
            <span className="hidden font-mono text-[10px] font-semibold tracking-wider uppercase text-[#00E599] sm:inline">
              ON AIR
            </span>
          )}
          <div className="flex items-center gap-1" role="group" aria-label="Replay event">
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
                  className={`inline-flex h-6 w-6 items-center justify-center border font-mono text-[10px] font-bold transition cursor-pointer ${
                    isHighlighted
                      ? activeCls
                      : "border-white/[0.12] bg-[#060709] text-slate-300 hover:border-white/30 hover:text-white"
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
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Collapse telemetry stage" : "Expand telemetry stage"}
              className="inline-flex h-6 items-center gap-1 border border-white/[0.12] bg-[#060709] px-2 font-mono text-[10px] text-slate-300 cursor-pointer"
            >
              <span>{mobileOpen ? "HIDE" : mobileSummary}</span>
              {mobileOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {showCanvas && (
        <div
          className={`relative w-full bg-[#060709] ${
            isDesktop ? "h-[328px]" : "aspect-[16/10]"
          }`}
        >
          <canvas
            ref={canvasRef}
            className="block h-full w-full"
            aria-label={
              mode === "pitch"
                ? "Hawk-Eye stadium pitch tracking map"
                : "360-degree wagon-wheel shot radar"
            }
          />

          {takeover && (
            <div
              key={takeover.id}
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
            >
              {takeover.kind === "WICKET" && (
                <div className="kinetic-wicket-flash absolute inset-0 bg-[#E11D48]/35" />
              )}
              {takeover.kind === "SIX" && (
                <div className="floodlight-sweep absolute -inset-y-10 w-1/2 bg-gradient-to-r from-transparent via-[#F5B800]/22 to-transparent" />
              )}
              {takeover.kind === "FOUR" && (
                <div className="speed-line-slice absolute right-0 bottom-0 left-0 h-0.5 bg-gradient-to-r from-transparent via-[#F5B800] to-transparent" />
              )}

              <div className="absolute inset-x-3 bottom-2.5 flex max-h-[62px] items-center justify-between gap-3 border border-white/15 bg-[#060709]/92 px-3 py-2 backdrop-blur-sm">
                <div className="flex min-w-0 items-center gap-2.5">
                  {takeover.metric && (
                    <span
                      className={`shrink-0 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.18em] uppercase ${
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
                      className={`font-display text-xl font-extrabold italic leading-none tracking-tight uppercase sm:text-2xl ${
                        takeover.kind === "WICKET"
                          ? "text-white"
                          : takeover.kind === "OVER"
                            ? "text-[#F3F6FA]"
                            : "text-[#F5B800]"
                      }`}
                    >
                      {takeover.headline}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] font-medium tracking-wide text-zinc-200 sm:text-[11px]">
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

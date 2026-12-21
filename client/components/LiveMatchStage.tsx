"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  StadiumEngine,
  type StageLowerThird,
} from "@/components/stage/stadiumEngine";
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
    commentary: null,
    createdAt: new Date().toISOString(),
  };
}

function getBannerStyles(kind: StageLowerThird["kind"]): {
  readonly container: string;
  readonly badge: string;
  readonly bar: string;
} {
  if (kind === "WICKET") {
    return {
      container:
        "border-[#FF2E4C]/70 bg-[#1B090D]/94 text-[#FFE3E7] shadow-[0_0_28px_-6px_rgba(255,46,76,0.7)]",
      badge: "bg-[#FF2E4C] text-white",
      bar: "bg-[#FF2E4C]",
    };
  }
  if (kind === "OVER") {
    return {
      container:
        "border-[#00E599]/55 bg-[#071C15]/94 text-[#D1FAE5] shadow-[0_0_24px_-8px_rgba(0,229,153,0.6)]",
      badge: "bg-[#00E599] text-[#042116]",
      bar: "bg-[#00E599]",
    };
  }
  return {
    container:
      "border-[#FBBF24]/70 bg-[#1D1506]/94 text-[#FEF3C7] shadow-[0_0_28px_-6px_rgba(251,191,36,0.68)]",
    badge: "bg-[#FBBF24] text-[#1C1202]",
    bar: "bg-[#FBBF24]",
  };
}

function computeOverStats(
  balls: readonly BallRecord[],
  ball: BallRecord | null,
): { overRuns: number; overWickets: number } {
  if (!ball) {
    return { overRuns: 0, overWickets: 0 };
  }
  let overRuns = 0;
  let overWickets = 0;
  for (const entry of balls) {
    if (entry.innings === ball.innings && entry.over === ball.over) {
      overRuns += entry.runs + entry.extras;
      if (entry.isWicket) {
        overWickets += 1;
      }
    }
  }
  return { overRuns, overWickets };
}

export function LiveMatchStage({ variant, isSpeaking }: LiveMatchStageProps) {
  const view = useActiveMatchView();
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StadiumEngine | null>(null);
  const previewSeqRef = useRef<number>(800000);
  const lastMatchIdRef = useRef<string>(view.meta.id);
  const lastSeqRef = useRef<number>(0);

  const [mobileOpen, setMobileOpen] = useState(true);
  const [lowerThird, setLowerThird] = useState<StageLowerThird | null>(null);
  const [activeOutcome, setActiveOutcome] = useState<string | null>(null);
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

    const engine = new StadiumEngine(canvasRef.current, {
      onLowerThird: (banner) => setLowerThird(banner),
      onActiveOutcome: (label) => setActiveOutcome(label),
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
    if (!latestBall) {
      lastSeqRef.current = 0;
      engine.resetSequence();
      return;
    }
    if (latestBall.seq < lastSeqRef.current) {
      lastSeqRef.current = 0;
      engine.resetSequence();
    }
    if (latestBall.seq === lastSeqRef.current) {
      if (latestBall.commentary) {
        engine.updateBallCommentary(latestBall.seq, latestBall.commentary);
      }
      return;
    }
    lastSeqRef.current = latestBall.seq;
    const stats = computeOverStats(view.balls, latestBall);
    engine.playBall(latestBall, {
      overRuns: stats.overRuns,
      overWickets: stats.overWickets,
      scoreText,
    });
  }, [latestBall, view.balls, scoreText]);

  const handlePreview = (chip: PreviewChip) => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    previewSeqRef.current += 1;
    const synthetic = buildPreviewBall(chip, latestBall, previewSeqRef.current);
    setActivePreviewChip(chip);
    if (previewChipTimerRef.current) {
      clearTimeout(previewChipTimerRef.current);
    }
    previewChipTimerRef.current = setTimeout(() => {
      setActivePreviewChip(null);
    }, 2200);
    engine.playBall(synthetic, {
      force: true,
      scoreText,
    });
  };

  const bannerStyles = lowerThird ? getBannerStyles(lowerThird.kind) : null;
  const headerTag = activeOutcome ?? (latestBall ? `${latestBall.over}.${latestBall.ballInOver}` : "READY");

  const headerContent = (
    <div className="flex h-[42px] items-center justify-between gap-2 px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-[#00E599] animate-pulse" />
        <span className="shrink-0 text-[11px] font-bold tracking-wider uppercase text-[#F3F6FA]">
          Live Pitch
        </span>
        <span className="truncate rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-300">
          {headerTag}
        </span>
        {isSpeaking && (
          <span className="hidden items-center gap-1 rounded-full border border-[#00E599]/35 bg-[#00E599]/12 px-2 py-0.5 text-[9.5px] font-bold tracking-wider uppercase text-[#00E599] sm:inline-flex">
            <span className="flex h-2.5 items-end gap-[1.5px]" aria-hidden="true">
              <span className="eq-bar h-2 w-[1.5px] rounded-full bg-[#00E599]" />
              <span className="eq-bar eq-bar-2 h-2.5 w-[1.5px] rounded-full bg-[#00E599]" />
              <span className="eq-bar eq-bar-3 h-1.5 w-[1.5px] rounded-full bg-[#00E599]" />
            </span>
            <span>ON AIR</span>
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {(["4", "6", "W", "1"] as const).map((chip) => {
          const active = activePreviewChip === chip;
          const activeClass =
            chip === "W"
              ? "border-[#FF2E4C]/70 bg-[#FF2E4C]/25 text-[#FFD5DA]"
              : chip === "1"
                ? "border-[#00E599]/60 bg-[#00E599]/20 text-[#C8FCE9]"
                : "border-[#FBBF24]/70 bg-[#FBBF24]/25 text-[#FEF08A]";
          return (
            <button
              key={chip}
              type="button"
              onClick={() => handlePreview(chip)}
              title={`Preview ${chip === "W" ? "WICKET" : chip === "1" ? "SINGLE" : chip === "4" ? "FOUR" : "SIX"} animation`}
              aria-label={`Preview ${chip === "W" ? "wicket" : chip} animation`}
              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold transition cursor-pointer active:scale-[0.94] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                active
                  ? activeClass
                  : "border-white/[0.12] bg-white/[0.05] text-slate-200 hover:border-white/30 hover:bg-white/[0.1]"
              }`}
            >
              {chip}
            </button>
          );
        })}

        {!isDesktop && (
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Collapse pitch stage" : "Expand pitch stage"}
            className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-slate-300 transition hover:bg-white/[0.1] cursor-pointer"
          >
            {mobileOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <section
      aria-label="Live stadium pitch stage"
      className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111722] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]"
    >
      <div className={showCanvas ? "border-b border-white/[0.06]" : ""}>
        {headerContent}
      </div>

      {showCanvas && (
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#060B12] lg:aspect-auto lg:h-[322px] xl:h-[346px]">
          <canvas
            ref={canvasRef}
            className="block h-full w-full"
            role="img"
            aria-label="Animated 2.5D night cricket stadium pitch and spectators"
          />

          {lowerThird && bannerStyles && (
            <div
              key={`${lowerThird.kind}-${lowerThird.headline}`}
              className={`pointer-events-none absolute right-0 bottom-3 left-0 mx-auto w-[88%] max-w-[460px] overflow-hidden -skew-x-6 rounded-xl border px-3 py-1.5 backdrop-blur-md sm:px-4 sm:py-2 ${
                reducedMotion ? "" : "card-rise"
              } ${bannerStyles.container}`}
              role="status"
              aria-live="polite"
            >
              {(lowerThird.kind === "FOUR" || lowerThird.kind === "SIX") &&
                !reducedMotion && (
                  <div
                    className="sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-amber-200/25 to-transparent"
                    aria-hidden="true"
                  />
                )}
              <div className="relative flex skew-x-6 items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-extrabold tracking-wider uppercase sm:text-lg">
                    {lowerThird.headline}
                  </div>
                  <div className="truncate text-[10.5px] font-medium text-slate-200/90 sm:text-xs">
                    {lowerThird.subline}
                  </div>
                </div>
                {lowerThird.badge && (
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wide sm:text-xs ${bannerStyles.badge}`}
                  >
                    {lowerThird.badge}
                  </span>
                )}
              </div>
              {!reducedMotion && (
                <div
                  className={`sting-progress mt-1 h-[2px] w-full rounded-full ${bannerStyles.bar}`}
                />
              )}
            </div>
          )}
        </div>
      )}

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {lowerThird
          ? `${lowerThird.headline}. ${lowerThird.subline}`
          : headerTag}
      </p>
    </section>
  );
}

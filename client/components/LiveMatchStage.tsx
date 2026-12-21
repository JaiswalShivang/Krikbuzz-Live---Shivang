"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import {
  BOWLER_STUMP_POS,
  PITCH_DURATION_SEC,
  PitchSequenceController,
  STRIKER_STUMP_POS,
  evaluatePitchPhase,
  mapBallToPitchAnimation,
  type PitchAnimationSpec,
  type PitchPhaseState,
} from "@/lib/pitchAnimation";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord } from "@/types/krikbuzz";

interface LiveMatchStageProps {
  readonly variant: "desktop" | "mobile";
  readonly isSpeaking: boolean;
}

function getTeamAccent(team: string): string {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return "#2563EB";
  }
  if (upper === "AUS") {
    return "#D9A72B";
  }
  return "#64748B";
}

function shortPlayerName(name: string | null | undefined, fallback: string): string {
  if (!name || !name.trim()) {
    return fallback;
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0]!.slice(0, 11);
  }
  return parts[parts.length - 1]!.slice(0, 11);
}

function resolveNonStrikerName(
  balls: readonly BallRecord[],
  currentBall: BallRecord | null,
): string {
  if (!currentBall) {
    return "Partner";
  }
  for (let i = balls.length - 1; i >= 0; i -= 1) {
    const candidate = balls[i]!;
    if (
      candidate.innings === currentBall.innings &&
      candidate.batter !== currentBall.batter
    ) {
      return shortPlayerName(candidate.batter, "Partner");
    }
  }
  return "Partner";
}

function buildPillWidth(label: string): number {
  return Math.max(46, Math.round(label.length * 6.2 + 14));
}

function buildIdlePhase(spec: PitchAnimationSpec | null): PitchPhaseState {
  if (!spec) {
    return {
      elapsedSec: PITCH_DURATION_SEC,
      normalizedProgress: 1,
      phase: "idle",
      bowlerProgress: 0,
      ballPosition: { x: 311, y: 126 },
      ballHeight: 0,
      shotProgress: 0,
      resolveProgress: 1,
      runnerOffset: 0,
      trailOpacity: 0,
      showLowerThird: false,
      lowerThirdOpacity: 0,
      stumpsTiltDeg: 0,
      bailScatter: 0,
      keeperRise: 0,
    };
  }
  return evaluatePitchPhase(spec, PITCH_DURATION_SEC);
}

function lowerThirdStyle(accent: PitchAnimationSpec["lowerThirdAccent"]): string {
  if (accent === "crimson") {
    return "border-rose-500/45 bg-rose-600/20 text-rose-200";
  }
  if (accent === "amber") {
    return "border-amber-500/45 bg-amber-500/20 text-amber-200";
  }
  return "border-white/20 bg-white/10 text-slate-200";
}

interface StingState {
  readonly key: number;
  readonly label: string;
  readonly accent: "amber" | "crimson" | "emerald";
}

function stingAccentClasses(accent: StingState["accent"]): {
  readonly wrapper: string;
  readonly bar: string;
} {
  if (accent === "crimson") {
    return {
      wrapper: "border-[#FF3B4E]/50 bg-[#1B0D11]/95 text-[#FFD5DA]",
      bar: "bg-[#FF3B4E]",
    };
  }
  if (accent === "amber") {
    return {
      wrapper: "border-[#FFB020]/50 bg-[#1C1609]/95 text-[#FFE7B3]",
      bar: "bg-[#FFB020]",
    };
  }
  return {
    wrapper: "border-[#00E599]/45 bg-[#081A14]/95 text-[#C8FCE9]",
    bar: "bg-[#00E599]",
  };
}

function buildStingForBall(ball: BallRecord): Omit<StingState, "key"> | null {
  if (ball.isWicket) {
    return { label: "WICKET!", accent: "crimson" };
  }
  if (ball.runs === 6) {
    return { label: "MAXIMUM · 6", accent: "amber" };
  }
  if (ball.runs === 4) {
    return { label: "FOUR · 4", accent: "amber" };
  }
  if (ball.isLegal && ball.ballInOver === 6) {
    return { label: "OVER COMPLETE", accent: "emerald" };
  }
  return null;
}

function renderTrailPath(
  spec: PitchAnimationSpec,
  phase: PitchPhaseState,
): string {
  const start = spec.impactPoint;
  const end = phase.ballPosition;
  if (spec.trailStyle === "aerial_amber") {
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2 - spec.aerialPeakHeight * 0.72;
    return `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y - phase.ballHeight}`;
  }
  const midX = (start.x + end.x) / 2 + spec.fieldDirection * 12;
  const midY = (start.y + end.y) / 2 - 4;
  return `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y}`;
}

export function LiveMatchStage({ variant, isSpeaking }: LiveMatchStageProps) {
  const latestBall = useMatchStore((state) => state.balls.at(-1) ?? null);
  const allBalls = useMatchStore((state) => state.balls);
  const battingTeam = useMatchStore(
    (state) => state.scorecard?.battingTeam ?? state.teamA,
  );
  const bowlingTeam = useMatchStore(
    (state) => state.scorecard?.bowlingTeam ?? state.teamB,
  );

  const reducedMotion = usePrefersReducedMotion();
  const isDesktop = variant === "desktop";
  const [isDesktopViewport, setIsDesktopViewport] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isExpanded = isDesktop ? isDesktopViewport : mobileOpen;

  useEffect(() => {
    if (!isDesktop || typeof window === "undefined" || !("matchMedia" in window)) {
      return;
    }
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopViewport(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [isDesktop]);

  const [controller] = useState(() => new PitchSequenceController());
  const rafRef = useRef<number | null>(null);
  const animStartRef = useRef<number>(0);
  const activeBallRef = useRef<BallRecord | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isExpandedRef = useRef<boolean>(isExpanded);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  const [displayBall, setDisplayBall] = useState<BallRecord | null>(null);
  const [impactClass, setImpactClass] = useState<string>("");
  const [impactKey, setImpactKey] = useState(0);
  const [sting, setSting] = useState<StingState | null>(null);
  const [elapsedSec, setElapsedSec] = useState(PITCH_DURATION_SEC);
  const stingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isExpandedRef.current = isExpanded;
    if (!isExpanded) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      controller.advance(PITCH_DURATION_SEC);
    }
  }, [isExpanded, controller]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLoop();
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
      if (stingTimerRef.current) {
        clearTimeout(stingTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
        if (activeBallRef.current) {
          controller.advance(PITCH_DURATION_SEC);
          setElapsedSec(PITCH_DURATION_SEC);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [controller]);

  useEffect(() => {
    if (!latestBall) {
      stopLoop();
      controller.reset();
      activeBallRef.current = null;
      return;
    }

    if (latestBall.seq < controller.getLastSeenSeq()) {
      stopLoop();
      controller.reset();
      activeBallRef.current = null;
    }

    const triggerFlash = (ball: BallRecord) => {
      if (reducedMotionRef.current) {
        return;
      }
      const nextSting = buildStingForBall(ball);
      if (nextSting) {
        if (stingTimerRef.current) {
          clearTimeout(stingTimerRef.current);
        }
        setSting({ ...nextSting, key: ball.seq });
        stingTimerRef.current = setTimeout(() => {
          setSting(null);
        }, 1900);
      }

      if (ball.isWicket) {
        if (flashTimerRef.current) {
          clearTimeout(flashTimerRef.current);
        }
        setImpactKey((prev) => prev + 1);
        setImpactClass("perimeter-flash-crimson micro-shake");
        flashTimerRef.current = setTimeout(() => {
          setImpactClass("");
        }, 620);
      } else if (ball.runs === 6) {
        if (flashTimerRef.current) {
          clearTimeout(flashTimerRef.current);
        }
        setImpactKey((prev) => prev + 1);
        setImpactClass("perimeter-flash-amber micro-shake");
        flashTimerRef.current = setTimeout(() => {
          setImpactClass("");
        }, 620);
      } else if (ball.runs === 4) {
        if (flashTimerRef.current) {
          clearTimeout(flashTimerRef.current);
        }
        setImpactKey((prev) => prev + 1);
        setImpactClass("perimeter-flash-amber");
        flashTimerRef.current = setTimeout(() => {
          setImpactClass("");
        }, 620);
      }
    };

    const startPlayback = (ball: BallRecord) => {
      stopLoop();
      activeBallRef.current = ball;
      animStartRef.current = performance.now();
      let startedFrame = false;

      const tick = (now: number) => {
        if (!isExpandedRef.current || document.hidden || reducedMotionRef.current) {
          setElapsedSec(PITCH_DURATION_SEC);
          controller.advance(PITCH_DURATION_SEC);
          rafRef.current = null;
          return;
        }

        if (!startedFrame) {
          startedFrame = true;
          animStartRef.current = now;
          setDisplayBall(ball);
          setElapsedSec(0);
          triggerFlash(ball);
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const elapsed = (now - animStartRef.current) / 1000;
        const nextQueued = controller.advance(elapsed);
        if (nextQueued) {
          activeBallRef.current = nextQueued;
          setDisplayBall(nextQueued);
          setElapsedSec(0);
          animStartRef.current = now;
          triggerFlash(nextQueued);
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const clamped = Math.min(PITCH_DURATION_SEC, elapsed);
        setElapsedSec(clamped);

        if (elapsed < PITCH_DURATION_SEC) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    const result = controller.receive(latestBall, {
      isHidden: typeof document !== "undefined" ? document.hidden : false,
      isCollapsed: !isExpandedRef.current,
      reducedMotion: reducedMotionRef.current,
    });

    if (result.action === "skip" && result.ball) {
      stopLoop();
      activeBallRef.current = result.ball;
      return;
    }

    if (result.action === "play" && result.ball) {
      startPlayback(result.ball);
    }
  }, [latestBall, controller]);

  const effectiveBall =
    latestBall === null
      ? null
      : isExpanded && !reducedMotion && elapsedSec < PITCH_DURATION_SEC && displayBall
        ? displayBall
        : latestBall;

  const spec = useMemo(
    () => (effectiveBall ? mapBallToPitchAnimation(effectiveBall) : null),
    [effectiveBall],
  );

  const latestSpec = useMemo(
    () => (latestBall ? mapBallToPitchAnimation(latestBall) : null),
    [latestBall],
  );

  const wagonWheelTrails = useMemo(() => {
    if (!effectiveBall) {
      return [];
    }
    const previousLegal = allBalls
      .filter(
        (ball) =>
          ball.innings === effectiveBall.innings &&
          ball.isLegal &&
          ball.seq < effectiveBall.seq,
      )
      .slice(-5);
    return previousLegal.map((ball, idx) => ({
      seq: ball.seq,
      spec: mapBallToPitchAnimation(ball),
      opacity: 0.16 + ((idx + 1) / Math.max(previousLegal.length, 1)) * 0.28,
    }));
  }, [allBalls, effectiveBall]);

  const phase = useMemo(
    () =>
      !spec || reducedMotion
        ? buildIdlePhase(spec)
        : evaluatePitchPhase(spec, elapsedSec),
    [spec, elapsedSec, reducedMotion],
  );

  const batAccent = getTeamAccent(battingTeam);
  const bowlAccent = getTeamAccent(bowlingTeam);

  const bowlerY = 86 + phase.bowlerProgress * 36;
  const bowlerStride =
    phase.phase === "delivery"
      ? Math.sin(phase.bowlerProgress * Math.PI * 3) * 6
      : 0;
  const bowlerArmAngle =
    phase.phase === "delivery"
      ? -120 + phase.bowlerProgress * 195
      : 28;

  const nonStrikerBaseY = 128;
  const strikerBaseY = 264;
  const runnerTravel = 114;
  const nonStrikerY = nonStrikerBaseY + phase.runnerOffset * runnerTravel;
  const strikerY = strikerBaseY - phase.runnerOffset * runnerTravel;

  const batSwingAngle = (() => {
    if (!spec || !spec.batterPlaysShot) {
      return -18;
    }
    const p = phase.shotProgress;
    switch (spec.shot) {
      case "COVER_DRIVE":
        return 18 - p * 86;
      case "LOFTED":
        return 26 - p * 124;
      case "PUSH":
        return 14 - p * 54;
      case "DEFENSIVE":
        return 8 - p * 22;
      case "MISS":
        return 16 - p * 68;
      case "EDGE":
        return 18 - p * 48;
      case "BOWLED":
        return 14 - p * 52;
      default:
        return -18;
    }
  })();

  const batterLabel = shortPlayerName(effectiveBall?.batter, "Batter");
  const bowlerLabel = shortPlayerName(effectiveBall?.bowler, "Bowler");
  const nonStrikerLabel = resolveNonStrikerName(allBalls, effectiveBall);
  const batterPillW = buildPillWidth(batterLabel);
  const bowlerPillW = buildPillWidth(bowlerLabel);
  const nonStrikerPillW = buildPillWidth(nonStrikerLabel);
  const keeperRiseOffset = phase.keeperRise * 10;
  const shadowScale = Math.max(0.32, 1 - phase.ballHeight / 140);
  const shadowOpacity = Math.max(0.14, 0.5 - phase.ballHeight / 210);

  const stageBody = (
    <div className="relative">
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0B1218]">
        <svg
          viewBox="36 22 568 320"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full select-none"
          role="img"
          aria-label="Live cricket pitch view"
        >
          <defs>
            <radialGradient id={`floodlight-${variant}`} cx="44%" cy="46%" r="58%">
              <stop offset="0%" stopColor="#1A2C36" />
              <stop offset="48%" stopColor="#101D24" />
              <stop offset="100%" stopColor="#091016" />
            </radialGradient>
            <linearGradient id={`pitch-turf-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6B5E48" />
              <stop offset="55%" stopColor="#584D3B" />
              <stop offset="100%" stopColor="#463D2E" />
            </linearGradient>
            <linearGradient id={`light-wash-${variant}`} x1="12%" y1="8%" x2="88%" y2="92%">
              <stop offset="0%" stopColor="#FFF7E6" stopOpacity="0.09" />
              <stop offset="48%" stopColor="#FFF7E6" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
            </linearGradient>
            <radialGradient id={`beam-left-${variant}`} cx="0%" cy="0%" r="72%">
              <stop offset="0%" stopColor="#E6F2FF" stopOpacity="0.11" />
              <stop offset="55%" stopColor="#E6F2FF" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#E6F2FF" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`beam-right-${variant}`} cx="100%" cy="0%" r="72%">
              <stop offset="0%" stopColor="#FFF3D6" stopOpacity="0.09" />
              <stop offset="55%" stopColor="#FFF3D6" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#FFF3D6" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`amber-trail-${variant}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.9" />
            </linearGradient>
            <clipPath id={`outfield-clip-${variant}`}>
              <ellipse cx="320" cy="196" rx="286" ry="152" />
            </clipPath>
            <filter id={`noise-${variant}`} x="0%" y="0%" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.82"
                numOctaves="2"
                stitchTiles="stitch"
              />
              <feColorMatrix type="saturate" values="0" />
            </filter>
          </defs>

          <rect width="640" height="360" fill="#091016" />
          <ellipse cx="320" cy="196" rx="286" ry="152" fill={`url(#floodlight-${variant})`} />

          <rect width="640" height="360" fill={`url(#beam-left-${variant})`} pointerEvents="none" />
          <rect width="640" height="360" fill={`url(#beam-right-${variant})`} pointerEvents="none" />

          <g clipPath={`url(#outfield-clip-${variant})`} opacity="0.22">
            {Array.from({ length: 14 }, (_, idx) => (
              <rect
                key={idx}
                x={30 + idx * 42}
                y={40}
                width="21"
                height="312"
                fill={idx % 2 === 0 ? "#1D313B" : "transparent"}
              />
            ))}
          </g>

          <rect
            width="640"
            height="360"
            filter={`url(#noise-${variant})`}
            opacity="0.04"
            clipPath={`url(#outfield-clip-${variant})`}
          />

          <ellipse
            cx="320"
            cy="196"
            rx="260"
            ry="136"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.5"
          />

          <ellipse
            cx="320"
            cy="196"
            rx="146"
            ry="82"
            fill="none"
            stroke="rgba(255,255,255,0.11)"
            strokeWidth="1"
            strokeDasharray="4 6"
          />

          <polygon
            points="296,118 344,118 364,284 276,284"
            fill={`url(#pitch-turf-${variant})`}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="0.75"
          />

          <ellipse cx="320" cy="226" rx="18" ry="6" fill="#463C2D" opacity="0.5" />
          <ellipse cx="320" cy="136" rx="12" ry="4" fill="#463C2D" opacity="0.4" />

          <g stroke="rgba(255,255,255,0.72)" strokeWidth="1.1">
            <line x1="292" y1="122" x2="348" y2="122" />
            <line x1="286" y1="138" x2="354" y2="138" />
            <line x1="296" y1="118" x2="296" y2="138" />
            <line x1="344" y1="118" x2="344" y2="138" />

            <line x1="268" y1="274" x2="372" y2="274" />
            <line x1="260" y1="258" x2="380" y2="258" />
            <line x1="278" y1="258" x2="278" y2="282" />
            <line x1="362" y1="258" x2="362" y2="282" />
          </g>

          <g transform={`translate(${BOWLER_STUMP_POS.x}, ${BOWLER_STUMP_POS.y})`}>
            <ellipse cx="4" cy="2" rx="10" ry="2.5" fill="rgba(0,0,0,0.42)" />
            <line x1="-5" y1="0" x2="-5" y2="-13" stroke="#E7DFCE" strokeWidth="1.7" />
            <line x1="0" y1="0" x2="0" y2="-13" stroke="#E7DFCE" strokeWidth="1.7" />
            <line x1="5" y1="0" x2="5" y2="-13" stroke="#E7DFCE" strokeWidth="1.7" />
            <line x1="-5.5" y1="-13.5" x2="5.5" y2="-13.5" stroke="#D1C7B2" strokeWidth="1.4" />
          </g>

          <g transform={`translate(298, ${bowlerY}) scale(0.92)`}>
            <ellipse cx="5" cy="14" rx="12" ry="4" fill="rgba(0,0,0,0.42)" />
            <line x1="-3" y1="2" x2={-6 - bowlerStride * 0.45} y2="13" stroke="#D7DEE4" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="3" y1="2" x2={5 + bowlerStride * 0.45} y2="13" stroke="#E8ECEF" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M-6,-13 L6,-13 L5,3 L-5,3 Z" fill="#E8ECEF" />
            <path d="M-6,-13 L6,-13 L5.5,-7 L-5.5,-7 Z" fill={bowlAccent} />
            <g transform={`translate(6, -11) rotate(${bowlerArmAngle})`}>
              <line x1="0" y1="0" x2="0" y2="-13" stroke="#E8ECEF" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="0" cy="-13" r="2.2" fill="#D5A684" />
            </g>
            <line x1="-6" y1="-11" x2="-11" y2="-2" stroke="#D7DEE4" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="0" cy="-19" r="5" fill="#D5A684" />
            <path d="M-5,-20 A5,5 0 0 1 5,-20 L7,-19 L-5,-19 Z" fill={bowlAccent} />
            <rect x={-bowlerPillW / 2 - 4} y="-46" width={bowlerPillW + 8} height="15" rx="4" fill="rgba(9,12,16,0.88)" stroke="rgba(255,255,255,0.12)" strokeWidth="0.6" />
            <text x="0" y="-35.5" textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              {bowlerLabel}
            </text>
          </g>

          <g transform={`translate(370, ${nonStrikerY}) scale(0.9)`}>
            <ellipse cx="4" cy="14" rx="11" ry="3.8" fill="rgba(0,0,0,0.4)" />
            <line x1="-3.5" y1="2" x2="-4.5" y2="13" stroke="#E8ECEF" strokeWidth="3.3" strokeLinecap="round" />
            <line x1="3.5" y1="2" x2="4.5" y2="13" stroke="#D5DCE2" strokeWidth="3.3" strokeLinecap="round" />
            <path d="M-6,-13 L6,-13 L5,3 L-5,3 Z" fill="#E8ECEF" />
            <path d="M-6,-13 L6,-13 L5.5,-7 L-5.5,-7 Z" fill={batAccent} />
            <line x1="-5.5" y1="-10" x2="-9" y2="-1" stroke="#E8ECEF" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="5.5" y1="-10" x2="9" y2="-1" stroke="#D5DCE2" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="9" y1="-1" x2="11" y2="11" stroke="#C79F65" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="0" cy="-19" r="4.8" fill="#D5A684" />
            <path d="M-5,-20 A5,5 0 0 1 5,-20 Z" fill={batAccent} />
            <rect x={-nonStrikerPillW / 2} y="-46" width={nonStrikerPillW} height="15" rx="4" fill="rgba(9,12,16,0.88)" stroke="rgba(255,255,255,0.12)" strokeWidth="0.6" />
            <text x="0" y="-35.5" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              {nonStrikerLabel}
            </text>
          </g>

          {wagonWheelTrails.map((trail) => {
            const stroke = trail.spec.isWicket
              ? "#FF3B4E"
              : trail.spec.isBoundary
                ? "#FFB020"
                : "#00E599";
            const midX =
              (trail.spec.impactPoint.x + trail.spec.endPoint.x) / 2 +
              trail.spec.fieldDirection * 10;
            const midY =
              (trail.spec.impactPoint.y + trail.spec.endPoint.y) / 2 -
              (trail.spec.aerialPeakHeight > 0 ? 18 : 4);
            return (
              <g key={`wheel-${trail.seq}`} opacity={trail.opacity}>
                <path
                  d={`M ${trail.spec.impactPoint.x} ${trail.spec.impactPoint.y} Q ${midX} ${midY} ${trail.spec.endPoint.x} ${trail.spec.endPoint.y}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={trail.spec.isBoundary ? 1.8 : 1.2}
                  strokeDasharray={trail.spec.isWicket ? "3 3" : undefined}
                  strokeLinecap="round"
                />
                <circle
                  cx={trail.spec.endPoint.x}
                  cy={trail.spec.endPoint.y}
                  r={trail.spec.isWicket ? 3.2 : 2.3}
                  fill={stroke}
                />
              </g>
            );
          })}

          {spec && spec.trailStyle !== "none" && !reducedMotion && phase.trailOpacity > 0.02 && (
            <path
              d={renderTrailPath(spec, phase)}
              fill="none"
              stroke={`url(#amber-trail-${variant})`}
              strokeWidth={spec.trailStyle === "aerial_amber" ? 2.6 : 2.2}
              strokeLinecap="round"
              opacity={phase.trailOpacity}
            />
          )}

          {spec && reducedMotion && (
            <g>
              <line
                x1={spec.impactPoint.x}
                y1={spec.impactPoint.y}
                x2={spec.endPoint.x}
                y2={spec.endPoint.y}
                stroke={
                  spec.isWicket
                    ? "#F43F5E"
                    : spec.isBoundary
                      ? "#F59E0B"
                      : "#CBD5E1"
                }
                strokeWidth="1.8"
                strokeDasharray="4 4"
                opacity="0.7"
              />
              <circle
                cx={spec.endPoint.x}
                cy={spec.endPoint.y}
                r="6"
                fill={
                  spec.isWicket
                    ? "#F43F5E"
                    : spec.isBoundary
                      ? "#F59E0B"
                      : "#E2E8F0"
                }
                stroke="#090C10"
                strokeWidth="1.5"
              />
            </g>
          )}

          {spec && !reducedMotion && phase.phase === "resolve" && !spec.isBoundary && !spec.isWicket && (
            <circle
              cx={spec.endPoint.x}
              cy={spec.endPoint.y}
              r={5 + phase.resolveProgress * 4}
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
              opacity={1 - phase.resolveProgress * 0.65}
            />
          )}

          <g transform={`translate(${STRIKER_STUMP_POS.x}, ${STRIKER_STUMP_POS.y})`}>
            <ellipse cx="5" cy="2" rx="14" ry="3.2" fill="rgba(0,0,0,0.45)" />
            <g transform={`rotate(${phase.stumpsTiltDeg * 0.8}, -6, 0)`}>
              <line x1="-6" y1="0" x2="-6" y2="-18" stroke="#EAE1CE" strokeWidth="2.1" />
            </g>
            <g transform={`rotate(${phase.stumpsTiltDeg}, 0, 0)`}>
              <line x1="0" y1="0" x2="0" y2="-18" stroke="#EAE1CE" strokeWidth="2.1" />
            </g>
            <g transform={`rotate(${phase.stumpsTiltDeg * 1.15}, 6, 0)`}>
              <line x1="6" y1="0" x2="6" y2="-18" stroke="#EAE1CE" strokeWidth="2.1" />
            </g>
            <line
              x1={-7 - phase.bailScatter * 12}
              y1={-18.8 - Math.sin(phase.bailScatter * Math.PI) * 16 + phase.bailScatter * 12}
              x2={-1 - phase.bailScatter * 12}
              y2={-18.8 - Math.sin(phase.bailScatter * Math.PI) * 14 + phase.bailScatter * 12}
              stroke="#D7CCB3"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <line
              x1={1 + phase.bailScatter * 14}
              y1={-18.8 - Math.sin(phase.bailScatter * Math.PI) * 20 + phase.bailScatter * 14}
              x2={7 + phase.bailScatter * 14}
              y2={-18.8 - Math.sin(phase.bailScatter * Math.PI) * 16 + phase.bailScatter * 14}
              stroke="#D7CCB3"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </g>

          <g transform={`translate(292, ${strikerY}) scale(1.06)`}>
            <ellipse cx="5" cy="18" rx="14" ry="4.5" fill="rgba(0,0,0,0.48)" />
            <line x1="-4.5" y1="3" x2="-7" y2="17" stroke="#EDF1F4" strokeWidth="4.4" strokeLinecap="round" />
            <line x1="4.5" y1="3" x2="7" y2="17" stroke="#DDE3E8" strokeWidth="4.4" strokeLinecap="round" />
            <path d="M-8,-15 L8,-15 L6.5,4 L-6.5,4 Z" fill="#EDF1F4" />
            <path d="M-8,-15 L8,-15 L7.5,-8 L-7.5,-8 Z" fill={batAccent} />
            <g transform={`translate(6, -9) rotate(${batSwingAngle})`}>
              <line x1="0" y1="0" x2="7" y2="9" stroke="#EDF1F4" strokeWidth="3" strokeLinecap="round" />
              <line x1="7" y1="9" x2="18" y2="21" stroke="#CFA467" strokeWidth="4.2" strokeLinecap="round" />
            </g>
            <line x1="-7" y1="-11" x2="-2" y2="-2" stroke="#DDE3E8" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="0" cy="-22" r="5.6" fill={batAccent} />
            <path d="M-3,-20 L5.8,-19.5" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
            <rect x={-batterPillW / 2 - 4} y="-49" width={batterPillW + 8} height="15" rx="4" fill="rgba(9,12,16,0.9)" stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" />
            <text x="0" y="-38.5" textAnchor="middle" fill="#F8FAFC" fontSize="9.5" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              {batterLabel}
            </text>
          </g>

          <g transform={`translate(324, ${308 - keeperRiseOffset}) scale(0.98)`}>
            <ellipse cx="4" cy="14" rx="15" ry="4.2" fill="rgba(0,0,0,0.46)" />
            <line x1="-6" y1="2" x2="-10" y2="12" stroke="#E8ECEF" strokeWidth="3.8" strokeLinecap="round" />
            <line x1="6" y1="2" x2="10" y2="12" stroke="#D5DCE2" strokeWidth="3.8" strokeLinecap="round" />
            <path d="M-8,-10 L8,-10 L7,4 L-7,4 Z" fill="#E8ECEF" />
            <path d="M-8,-10 L8,-10 L7.5,-4.5 L-7.5,-4.5 Z" fill={bowlAccent} />
            <circle cx="-11" cy="-2" r="3" fill={bowlAccent} />
            <circle cx="11" cy="-2" r="3" fill={bowlAccent} />
            <circle cx="0" cy="-16" r="5" fill="#D5A684" />
            <path d="M-5,-17 A5,5 0 0 1 5,-17 Z" fill={bowlAccent} />
            <rect x="-24" y="18" width="48" height="14" rx="4" fill="rgba(9,12,16,0.88)" stroke="rgba(255,255,255,0.12)" strokeWidth="0.6" />
            <text x="0" y="28" textAnchor="middle" fill="#CBD5E1" fontSize="9" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              Keeper
            </text>
          </g>

          {spec && !reducedMotion && (
            <g>
              <ellipse
                cx={phase.ballPosition.x + 2}
                cy={phase.ballPosition.y + 2}
                rx={4 * shadowScale}
                ry={2 * shadowScale}
                fill="rgba(0,0,0,1)"
                opacity={shadowOpacity}
              />
              <circle
                cx={phase.ballPosition.x}
                cy={phase.ballPosition.y - phase.ballHeight}
                r="3.8"
                fill="#F8FAFC"
                stroke="#0F172A"
                strokeWidth="0.8"
              />
              <circle
                cx={phase.ballPosition.x - 1}
                cy={phase.ballPosition.y - phase.ballHeight - 1}
                r="1.1"
                fill="#FFFFFF"
                opacity="0.9"
              />
            </g>
          )}

          <rect width="640" height="360" fill={`url(#light-wash-${variant})`} pointerEvents="none" />
        </svg>

        {isSpeaking && (
          <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#00E599]/35 bg-[#090C10]/90 px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase text-[#00E599]">
            <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
              <span
                className={`h-2.5 w-[2px] rounded-full bg-[#00E599] ${reducedMotion ? "" : "eq-bar"}`}
              />
              <span
                className={`h-3 w-[2px] rounded-full bg-[#00E599] ${reducedMotion ? "" : "eq-bar eq-bar-2"}`}
              />
              <span
                className={`h-2 w-[2px] rounded-full bg-[#00E599] ${reducedMotion ? "" : "eq-bar eq-bar-3"}`}
              />
            </span>
            <span>ON AIR</span>
          </div>
        )}

        {sting && !reducedMotion && (
          <div
            key={`sting-${sting.key}`}
            className={`sting-slide-in pointer-events-none absolute bottom-3 left-3 overflow-hidden rounded-md border px-3.5 py-1.5 shadow-lg backdrop-blur-sm ${stingAccentClasses(sting.accent).wrapper}`}
            aria-hidden="true"
          >
            <div className="skew-x-6 font-display text-sm font-bold tracking-wider uppercase">
              {sting.label}
            </div>
            <div
              className={`sting-progress mt-1 h-[2px] w-full ${stingAccentClasses(sting.accent).bar}`}
            />
          </div>
        )}

        {spec && spec.lowerThirdText && !sting && (reducedMotion || phase.showLowerThird) && (
          <div
            style={{ opacity: reducedMotion ? 1 : phase.lowerThirdOpacity }}
            className={`absolute bottom-2.5 left-2.5 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wider uppercase transition-opacity ${lowerThirdStyle(spec.lowerThirdAccent)}`}
          >
            {spec.lowerThirdText}
          </div>
        )}

        {effectiveBall && (
          <div className="absolute right-2.5 bottom-2.5 rounded-full bg-[#090C10]/80 px-2.5 py-1 text-[11px] font-medium text-slate-300">
            <span className="font-mono tabular-nums text-slate-400">
              {effectiveBall.over}.{effectiveBall.ballInOver}
            </span>{" "}
            · {spec?.shortTitle}
          </div>
        )}
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {latestSpec ? latestSpec.liveAnnouncement : "Waiting for live delivery."}
      </p>
    </div>
  );

  if (isDesktop) {
    return (
      <section
        key={impactClass ? `stage-d-${impactKey}` : "stage-d"}
        aria-label="Live pitch stage"
        className={`overflow-hidden rounded-xl border border-white/[0.07] bg-[#11161F] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] ${impactClass}`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
          <h2 className="text-xs font-semibold text-slate-200">Pitch View</h2>
          <span className="text-[11px] text-slate-400">
            {latestSpec ? latestSpec.summaryLabel : "Awaiting delivery"}
          </span>
        </div>
        {stageBody}
      </section>
    );
  }

  return (
    <section
      key={impactClass ? `stage-m-${impactKey}` : "stage-m"}
      aria-label="Live pitch stage"
      className={`overflow-hidden rounded-xl border border-white/[0.07] bg-[#11161F] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] ${impactClass}`}
    >
      <button
        type="button"
        onClick={() => {
          setElapsedSec(PITCH_DURATION_SEC);
          if (latestBall) {
            setDisplayBall(latestBall);
          }
          setMobileOpen((prev) => !prev);
        }}
        aria-expanded={mobileOpen}
        aria-label="Toggle live pitch view"
        className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-white/[0.02] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-xs font-semibold text-[#F3F6FA]">
            Pitch View
          </span>
          <span className="text-white/20">·</span>
          <span className="truncate text-xs text-slate-300">
            {latestSpec ? latestSpec.summaryLabel : "Awaiting delivery"}
          </span>
        </div>
        {mobileOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>
      {mobileOpen && <div className="border-t border-white/[0.06]">{stageBody}</div>}
    </section>
  );
}

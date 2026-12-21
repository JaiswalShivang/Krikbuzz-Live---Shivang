"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useActiveMatchView } from "@/hooks/useActiveMatchView";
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
import type { BallRecord } from "@/types/krikbuzz";

interface LiveMatchStageProps {
  readonly variant: "desktop" | "mobile";
  readonly isSpeaking: boolean;
}

type PreviewEventKind = "FOUR" | "SIX" | "WICKET";

type BannerKind = PreviewEventKind | "OVER";

interface BannerState {
  readonly key: number;
  readonly kind: BannerKind;
  readonly headline: string;
  readonly subline: string;
}

const SPARK_OFFSETS: readonly { readonly dx: number; readonly dy: number }[] = [
  { dx: -14, dy: -8 },
  { dx: 12, dy: -12 },
  { dx: -8, dy: 9 },
  { dx: 16, dy: 4 },
  { dx: 0, dy: -15 },
];

const OUTFIELDERS: readonly {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}[] = [
  { x: 142, y: 162, scale: 0.62 },
  { x: 492, y: 168, scale: 0.62 },
  { x: 170, y: 244, scale: 0.68 },
  { x: 472, y: 248, scale: 0.68 },
  { x: 320, y: 98, scale: 0.56 },
];

function getTeamAccent(team: string): string {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return "#2563EB";
  }
  if (upper === "AUS") {
    return "#EAB308";
  }
  if (upper === "MI") {
    return "#0284C7";
  }
  if (upper === "CSK") {
    return "#FACC15";
  }
  return "#64748B";
}

function getTeamSecondary(team: string): string {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return "#1E3A8A";
  }
  if (upper === "AUS") {
    return "#166534";
  }
  if (upper === "MI") {
    return "#0C4A6E";
  }
  if (upper === "CSK") {
    return "#854D0E";
  }
  return "#334155";
}

function shortPlayerName(
  name: string | null | undefined,
  fallback: string,
): string {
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

function buildPreviewBall(
  kind: PreviewEventKind,
  baseBall: BallRecord | null,
  seq: number,
): BallRecord {
  return {
    id: `preview-${kind}-${seq}`,
    matchId: baseBall?.matchId ?? "demo",
    seq,
    innings: baseBall?.innings ?? 1,
    over: baseBall?.over ?? 2,
    ballInOver: baseBall?.ballInOver ?? 4,
    isLegal: true,
    runs: kind === "SIX" ? 6 : kind === "FOUR" ? 4 : 0,
    extras: 0,
    extraType: null,
    isWicket: kind === "WICKET",
    wicketType: kind === "WICKET" ? "bowled" : null,
    batter: baseBall?.batter ?? "S. Smith",
    bowler: baseBall?.bowler ?? "K. Yadav",
    commentary: null,
    createdAt: new Date().toISOString(),
  };
}

function buildBannerForBall(
  ball: BallRecord,
  allBalls: readonly BallRecord[],
  battingTeam: string,
  scoreLabel: string,
  key: number,
): BannerState | null {
  if (ball.isWicket) {
    const dismissal = ball.wicketType
      ? ball.wicketType.replace(/_/g, " ").toUpperCase()
      : "CAUGHT BEHIND";
    let batterRuns = 0;
    let batterBalls = 0;
    for (const entry of allBalls) {
      if (entry.innings === ball.innings && entry.batter === ball.batter) {
        batterRuns += entry.runs;
        if (entry.extraType !== "WD") {
          batterBalls += 1;
        }
      }
    }
    return {
      key,
      kind: "WICKET",
      headline: `WICKET · ${dismissal}`,
      subline: `${ball.batter} b ${ball.bowler} · ${batterRuns} (${batterBalls}b)`,
    };
  }
  if (ball.runs === 6) {
    return {
      key,
      kind: "SIX",
      headline: "MAXIMUM · SIX RUNS",
      subline: `${ball.batter} launches ${ball.bowler} over the rope`,
    };
  }
  if (ball.runs === 4) {
    return {
      key,
      kind: "FOUR",
      headline: "FOUR · BOUNDARY",
      subline: `Cracked into the gap by ${ball.batter}`,
    };
  }
  if (ball.isLegal && ball.ballInOver === 6) {
    let overRuns = 0;
    let overWkts = 0;
    for (const entry of allBalls) {
      if (entry.innings === ball.innings && entry.over === ball.over) {
        overRuns += entry.runs + entry.extras;
        if (entry.isWicket) {
          overWkts += 1;
        }
      }
    }
    return {
      key,
      kind: "OVER",
      headline: `OVER COMPLETE · ${overRuns} RUNS · ${overWkts} WKT`,
      subline: `${battingTeam} ${scoreLabel}`,
    };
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
    const midY = (start.y + end.y) / 2 - spec.aerialPeakHeight * 0.78;
    return `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y - phase.ballHeight}`;
  }
  const midX = (start.x + end.x) / 2 + spec.fieldDirection * 12;
  const midY = (start.y + end.y) / 2 - 4;
  return `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y}`;
}

export function LiveMatchStage({ variant, isSpeaking }: LiveMatchStageProps) {
  const view = useActiveMatchView();
  const latestBall = view.balls.at(-1) ?? null;
  const allBalls = view.balls;
  const battingTeam = view.scorecard?.battingTeam ?? view.teamA;
  const bowlingTeam = view.scorecard?.bowlingTeam ?? view.teamB;
  const scoreLabel = view.scorecard
    ? `${view.scorecard.runs}/${view.scorecard.wickets}`
    : "0/0";
  const allBallsRef = useRef(allBalls);
  const battingTeamRef = useRef(battingTeam);
  const scoreLabelRef = useRef(scoreLabel);

  useEffect(() => {
    allBallsRef.current = allBalls;
    battingTeamRef.current = battingTeam;
    scoreLabelRef.current = scoreLabel;
  }, [allBalls, battingTeam, scoreLabel]);

  const reducedMotion = usePrefersReducedMotion();
  const isDesktop = variant === "desktop";
  const [isDesktopViewport, setIsDesktopViewport] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(true);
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
  const previewRafRef = useRef<number | null>(null);
  const animStartRef = useRef<number>(0);
  const activeBallRef = useRef<BallRecord | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewSeqRef = useRef<number>(900000);
  const isExpandedRef = useRef<boolean>(isExpanded);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  const [displayBall, setDisplayBall] = useState<BallRecord | null>(null);
  const [previewBall, setPreviewBall] = useState<BallRecord | null>(null);
  const [activeChip, setActiveChip] = useState<PreviewEventKind | null>(null);
  const [impactClass, setImpactClass] = useState<string>("");
  const [vignetteClass, setVignetteClass] = useState<string>("");
  const [impactKey, setImpactKey] = useState(0);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [elapsedSec, setElapsedSec] = useState(PITCH_DURATION_SEC);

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

  const stopPreviewLoop = () => {
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLoop();
      stopPreviewLoop();
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const triggerEventEffects = (ball: BallRecord, effectKey: number) => {
    const nextBanner = buildBannerForBall(
      ball,
      allBallsRef.current,
      battingTeamRef.current,
      scoreLabelRef.current,
      effectKey,
    );
    if (nextBanner) {
      if (nextBanner.kind !== "OVER") {
        setActiveChip(nextBanner.kind);
      }
      setBanner(nextBanner);
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = setTimeout(() => {
        setBanner(null);
        setActiveChip(null);
      }, 2200);
    }

    if (reducedMotionRef.current) {
      return;
    }

    if (ball.isWicket) {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
      setImpactKey((prev) => prev + 1);
      setImpactClass("perimeter-flash-crimson micro-shake");
      setVignetteClass("vignette-pulse-crimson");
      flashTimerRef.current = setTimeout(() => {
        setImpactClass("");
        setVignetteClass("");
      }, 720);
    } else if (ball.runs === 6) {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
      setImpactKey((prev) => prev + 1);
      setImpactClass("perimeter-flash-amber micro-shake");
      setVignetteClass("vignette-pulse-amber");
      flashTimerRef.current = setTimeout(() => {
        setImpactClass("");
        setVignetteClass("");
      }, 750);
    } else if (ball.runs === 4) {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
      setImpactKey((prev) => prev + 1);
      setImpactClass("perimeter-flash-amber");
      setVignetteClass("vignette-pulse-amber");
      flashTimerRef.current = setTimeout(() => {
        setImpactClass("");
        setVignetteClass("");
      }, 720);
    }
  };

  const handlePreview = (kind: PreviewEventKind) => {
    stopLoop();
    stopPreviewLoop();
    previewSeqRef.current += 1;
    const seq = previewSeqRef.current;
    const synthetic = buildPreviewBall(kind, latestBall, seq);
    setPreviewBall(synthetic);
    setDisplayBall(synthetic);
    triggerEventEffects(synthetic, seq);

    if (reducedMotionRef.current) {
      setElapsedSec(PITCH_DURATION_SEC);
      return;
    }

    let start: number | null = null;
    setElapsedSec(0);
    const tick = (now: number) => {
      if (start === null) {
        start = now;
        previewRafRef.current = requestAnimationFrame(tick);
        return;
      }
      const elapsed = (now - start) / 1000;
      setElapsedSec(Math.min(PITCH_DURATION_SEC, elapsed));
      if (elapsed < PITCH_DURATION_SEC) {
        previewRafRef.current = requestAnimationFrame(tick);
      } else {
        previewRafRef.current = null;
        setPreviewBall(null);
      }
    };
    previewRafRef.current = requestAnimationFrame(tick);
  };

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

    const startPlayback = (ball: BallRecord) => {
      stopLoop();
      stopPreviewLoop();
      setPreviewBall(null);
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
          triggerEventEffects(ball, ball.seq);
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
          triggerEventEffects(nextQueued, nextQueued.seq);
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
    previewBall ??
    (latestBall === null
      ? null
      : isExpanded && !reducedMotion && elapsedSec < PITCH_DURATION_SEC && displayBall
        ? displayBall
        : latestBall);

  const spec = effectiveBall ? mapBallToPitchAnimation(effectiveBall) : null;
  const latestSpec = latestBall ? mapBallToPitchAnimation(latestBall) : null;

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
  const batSecondary = getTeamSecondary(battingTeam);
  const bowlAccent = getTeamAccent(bowlingTeam);
  const bowlSecondary = getTeamSecondary(bowlingTeam);

  const bowlerY = 104 + phase.bowlerProgress * 28;
  const bowlerStride =
    phase.phase === "delivery"
      ? Math.sin(phase.bowlerProgress * Math.PI * 3) * 6
      : 0;
  const bowlerArmAngle =
    phase.phase === "delivery" ? -120 + phase.bowlerProgress * 195 : 28;

  const nonStrikerBaseY = 134;
  const strikerBaseY = 264;
  const runnerTravel = 108;
  const nonStrikerY = nonStrikerBaseY + phase.runnerOffset * runnerTravel;
  const strikerY = strikerBaseY - phase.runnerOffset * runnerTravel;

  const batSwingAngle = (() => {
    if (!spec || !spec.batterPlaysShot) {
      return -18;
    }
    const p = phase.shotProgress;
    switch (spec.shot) {
      case "COVER_DRIVE":
        return 18 - p * 88;
      case "LOFTED":
        return 26 - p * 126;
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
  const isWicketActive = Boolean(spec?.isWicket && phase.phase === "resolve");
  const isFourActive = Boolean(
    effectiveBall?.runs === 4 && phase.resolveProgress > 0.35,
  );
  const ballColor = spec?.isWicket
    ? "#FF3B4E"
    : spec?.isBoundary
      ? "#FDE047"
      : "#F8FAFC";

  const stageBody = (
    <div className="relative">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#080F17] lg:aspect-auto lg:h-[318px] xl:h-[340px]">
        <svg
          viewBox="30 14 580 330"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full select-none"
          role="img"
          aria-label="Live cricket stadium pitch view"
        >
          <defs>
            <linearGradient id={`sky-${variant}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#070C13" />
              <stop offset="52%" stopColor="#0C1724" />
              <stop offset="100%" stopColor="#0B2216" />
            </linearGradient>
            <radialGradient id={`turf-base-${variant}`} cx="50%" cy="56%" r="58%">
              <stop offset="0%" stopColor="#164228" />
              <stop offset="48%" stopColor="#10311E" />
              <stop offset="100%" stopColor="#0A1F13" />
            </radialGradient>
            <radialGradient id={`beam-l-${variant}`} cx="8%" cy="4%" r="62%">
              <stop offset="0%" stopColor="#FFF7DE" stopOpacity="0.24" />
              <stop offset="40%" stopColor="#FFF2CC" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#FFF2CC" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`beam-r-${variant}`} cx="92%" cy="4%" r="62%">
              <stop offset="0%" stopColor="#FFF7DE" stopOpacity="0.22" />
              <stop offset="40%" stopColor="#FFF2CC" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#FFF2CC" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`pitch-clay-${variant}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#B89970" />
              <stop offset="45%" stopColor="#C9AA81" />
              <stop offset="100%" stopColor="#9B7E58" />
            </linearGradient>
            <linearGradient id={`gold-comet-${variant}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.08" />
              <stop offset="65%" stopColor="#FBBF24" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#FEF08A" stopOpacity="1" />
            </linearGradient>
            <linearGradient id={`red-comet-${variant}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF3B4E" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#FF6B7B" stopOpacity="0.95" />
            </linearGradient>
            <filter id={`glow-gold-${variant}`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id={`glow-red-${variant}`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect width="640" height="360" fill={`url(#sky-${variant})`} />

          <path
            d="M 28,132 Q 320,40 612,132 L 612,174 L 28,174 Z"
            fill="#0D1622"
            opacity="0.92"
          />
          <path
            d="M 28,136 Q 320,46 612,136"
            fill="none"
            stroke="rgba(255,244,210,0.22)"
            strokeWidth="2"
            strokeDasharray="2 7"
          />
          <path
            d="M 48,148 Q 320,62 592,148"
            fill="none"
            stroke="rgba(148,163,184,0.16)"
            strokeWidth="1.5"
            strokeDasharray="1 5"
          />

          <rect x="64" y="16" width="22" height="6" rx="2" fill="#FFF9E6" opacity="0.9" />
          <rect x="554" y="16" width="22" height="6" rx="2" fill="#FFF9E6" opacity="0.88" />
          <rect width="640" height="360" fill={`url(#beam-l-${variant})`} pointerEvents="none" />
          <rect width="640" height="360" fill={`url(#beam-r-${variant})`} pointerEvents="none" />

          <ellipse cx="320" cy="212" rx="302" ry="156" fill={`url(#turf-base-${variant})`} />
          <ellipse cx="320" cy="212" rx="272" ry="140" fill="#123822" opacity="0.55" />
          <ellipse cx="320" cy="212" rx="236" ry="120" fill="#0E2D1B" opacity="0.55" />
          <ellipse cx="320" cy="212" rx="198" ry="102" fill="#133A24" opacity="0.6" />
          <ellipse cx="320" cy="212" rx="160" ry="84" fill="#0F301D" opacity="0.55" />

          <ellipse
            cx="320"
            cy="210"
            rx="262"
            ry="134"
            fill="none"
            stroke={isFourActive ? "#FBBF24" : "rgba(255,255,255,0.42)"}
            strokeWidth={isFourActive ? "3.2" : "1.8"}
            filter={isFourActive ? `url(#glow-gold-${variant})` : undefined}
          />
          {isFourActive && (
            <g>
              <ellipse
                cx="320"
                cy="210"
                rx={262 + (phase.resolveProgress - 0.35) * 18}
                ry={134 + (phase.resolveProgress - 0.35) * 10}
                fill="none"
                stroke="#FDE047"
                strokeWidth="1.8"
                opacity={Math.max(0, 1 - (phase.resolveProgress - 0.35) * 1.4)}
              />
              {SPARK_OFFSETS.map((offset, idx) => (
                <circle
                  key={`fspark-${idx}`}
                  cx={spec!.endPoint.x + offset.dx * phase.resolveProgress}
                  cy={spec!.endPoint.y + offset.dy * phase.resolveProgress}
                  r={1.8}
                  fill="#FEF08A"
                  opacity={Math.max(0, 1 - phase.resolveProgress * 0.9)}
                />
              ))}
            </g>
          )}

          {effectiveBall?.runs === 6 && !reducedMotion && phase.phase === "resolve" && (
            <g>
              {SPARK_OFFSETS.map((offset, idx) => (
                <circle
                  key={`sember-${idx}`}
                  cx={phase.ballPosition.x + offset.dx * (0.4 + phase.resolveProgress)}
                  cy={phase.ballPosition.y - phase.ballHeight + offset.dy * (0.6 + phase.resolveProgress)}
                  r={idx % 2 === 0 ? 2.1 : 1.5}
                  fill={idx % 2 === 0 ? "#FDE047" : "#F59E0B"}
                  opacity={Math.max(0, 0.95 - phase.resolveProgress * 0.9)}
                  filter={`url(#glow-gold-${variant})`}
                />
              ))}
            </g>
          )}

          <ellipse
            cx="320"
            cy="210"
            rx="144"
            ry="76"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.2"
            strokeDasharray="5 5"
          />

          <polygon
            points="296,120 344,120 368,288 272,288"
            fill={`url(#pitch-clay-${variant})`}
            stroke="rgba(255,255,255,0.25)"
            strokeWidth="0.9"
          />
          <ellipse cx="320" cy="226" rx="18" ry="5" fill="#8E724F" opacity="0.45" />
          <ellipse cx="320" cy="140" rx="12" ry="3.5" fill="#8E724F" opacity="0.4" />

          <g stroke="rgba(255,255,255,0.88)" strokeWidth="1.25">
            <line x1="292" y1="126" x2="348" y2="126" />
            <line x1="286" y1="142" x2="354" y2="142" />
            <line x1="296" y1="122" x2="296" y2="142" />
            <line x1="344" y1="122" x2="344" y2="142" />
            <line x1="264" y1="274" x2="376" y2="274" />
            <line x1="256" y1="258" x2="384" y2="258" />
            <line x1="274" y1="258" x2="274" y2="284" />
            <line x1="366" y1="258" x2="366" y2="284" />
          </g>

          {OUTFIELDERS.map((fielder, idx) => (
            <g
              key={idx}
              transform={`translate(${fielder.x}, ${fielder.y}) scale(${fielder.scale})`}
              opacity="0.88"
            >
              <ellipse cx="3" cy="13" rx="10" ry="3" fill="rgba(0,0,0,0.38)" />
              <line x1="-3" y1="2" x2="-4" y2="12" stroke={bowlSecondary} strokeWidth="3.2" strokeLinecap="round" />
              <line x1="3" y1="2" x2="4" y2="12" stroke={bowlSecondary} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M-6,-11 L6,-11 L5,3 L-5,3 Z" fill={bowlAccent} />
              <circle cx="0" cy="-16" r="4.5" fill="#D5A684" />
            </g>
          ))}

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

          <g transform={`translate(${BOWLER_STUMP_POS.x}, ${BOWLER_STUMP_POS.y})`}>
            <ellipse cx="4" cy="2" rx="10" ry="2.5" fill="rgba(0,0,0,0.45)" />
            <line x1="-5" y1="0" x2="-5" y2="-13" stroke="#F8FAFC" strokeWidth="1.9" />
            <line x1="0" y1="0" x2="0" y2="-13" stroke="#F8FAFC" strokeWidth="1.9" />
            <line x1="5" y1="0" x2="5" y2="-13" stroke="#F8FAFC" strokeWidth="1.9" />
            <line x1="-5.5" y1="-13.5" x2="5.5" y2="-13.5" stroke="#E2E8F0" strokeWidth="1.5" />
          </g>

          <g transform={`translate(298, ${bowlerY}) scale(0.92)`}>
            <ellipse cx="5" cy="14" rx="12" ry="4" fill="rgba(0,0,0,0.45)" />
            <line x1="-3" y1="2" x2={-6 - bowlerStride * 0.45} y2="13" stroke={bowlSecondary} strokeWidth="3.4" strokeLinecap="round" />
            <line x1="3" y1="2" x2={5 + bowlerStride * 0.45} y2="13" stroke={bowlSecondary} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M-6,-13 L6,-13 L5,3 L-5,3 Z" fill={bowlAccent} />
            <g transform={`translate(6, -11) rotate(${bowlerArmAngle})`}>
              <line x1="0" y1="0" x2="0" y2="-13" stroke={bowlAccent} strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="0" cy="-13" r="2.2" fill="#D5A684" />
            </g>
            <line x1="-6" y1="-11" x2="-11" y2="-2" stroke={bowlAccent} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="-19" r="5" fill="#D5A684" />
            <path d="M-5,-20 A5,5 0 0 1 5,-20 L7,-19 L-5,-19 Z" fill={bowlSecondary} />
            <rect x={-bowlerPillW / 2 - 4} y="-46" width={bowlerPillW + 8} height="15" rx="4" fill="rgba(9,12,16,0.9)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" />
            <text x="0" y="-35.5" textAnchor="middle" fill="#F1F5F9" fontSize="9.5" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              {bowlerLabel}
            </text>
          </g>

          <g transform={`translate(372, ${nonStrikerY}) scale(0.9)`}>
            <ellipse cx="4" cy="14" rx="11" ry="3.8" fill="rgba(0,0,0,0.42)" />
            <line x1="-3.5" y1="2" x2="-4.5" y2="13" stroke={batSecondary} strokeWidth="3.4" strokeLinecap="round" />
            <line x1="3.5" y1="2" x2="4.5" y2="13" stroke={batSecondary} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M-6,-13 L6,-13 L5,3 L-5,3 Z" fill={batAccent} />
            <line x1="-5.5" y1="-10" x2="-9" y2="-1" stroke={batAccent} strokeWidth="2.6" strokeLinecap="round" />
            <line x1="5.5" y1="-10" x2="9" y2="-1" stroke={batAccent} strokeWidth="2.6" strokeLinecap="round" />
            <line x1="9" y1="-1" x2="11" y2="11" stroke="#D4A76A" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="0" cy="-19" r="4.8" fill={batSecondary} />
            <rect x={-nonStrikerPillW / 2} y="-46" width={nonStrikerPillW} height="15" rx="4" fill="rgba(9,12,16,0.9)" stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" />
            <text x="0" y="-35.5" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              {nonStrikerLabel}
            </text>
          </g>

          {spec && spec.trailStyle !== "none" && !reducedMotion && phase.trailOpacity > 0.02 && (
            <path
              d={renderTrailPath(spec, phase)}
              fill="none"
              stroke={`url(#gold-comet-${variant})`}
              strokeWidth={spec.trailStyle === "aerial_amber" ? 3.8 : 3.2}
              strokeLinecap="round"
              opacity={phase.trailOpacity}
              filter={`url(#glow-gold-${variant})`}
            />
          )}

          {spec && spec.isWicket && !reducedMotion && phase.phase !== "delivery" && (
            <path
              d={`M ${spec.impactPoint.x} ${spec.impactPoint.y - 4} L ${STRIKER_STUMP_POS.x} ${STRIKER_STUMP_POS.y - 10}`}
              fill="none"
              stroke={`url(#red-comet-${variant})`}
              strokeWidth="2.8"
              strokeLinecap="round"
              filter={`url(#glow-red-${variant})`}
            />
          )}

          <g
            transform={`translate(${STRIKER_STUMP_POS.x}, ${STRIKER_STUMP_POS.y})`}
            filter={isWicketActive ? `url(#glow-red-${variant})` : undefined}
          >
            <ellipse cx="5" cy="2" rx="14" ry="3.4" fill="rgba(0,0,0,0.5)" />
            <g transform={`rotate(${phase.stumpsTiltDeg * 0.85}, -6, 0)`}>
              <line x1="-6" y1="0" x2="-6" y2="-19" stroke={isWicketActive ? "#FF3B4E" : "#F8FAFC"} strokeWidth="2.3" />
            </g>
            <g transform={`rotate(${phase.stumpsTiltDeg}, 0, 0)`}>
              <line x1="0" y1="0" x2="0" y2="-19" stroke={isWicketActive ? "#FF3B4E" : "#F8FAFC"} strokeWidth="2.3" />
            </g>
            <g transform={`rotate(${phase.stumpsTiltDeg * 1.25}, 6, 0)`}>
              <line x1="6" y1="0" x2="6" y2="-19" stroke={isWicketActive ? "#FF3B4E" : "#F8FAFC"} strokeWidth="2.3" />
            </g>
            <line
              x1={-7 - phase.bailScatter * 16}
              y1={-19.8 - Math.sin(phase.bailScatter * Math.PI) * 20 + phase.bailScatter * 14}
              x2={-1 - phase.bailScatter * 16}
              y2={-19.8 - Math.sin(phase.bailScatter * Math.PI) * 16 + phase.bailScatter * 14}
              stroke={isWicketActive ? "#FF7585" : "#E2E8F0"}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1={1 + phase.bailScatter * 18}
              y1={-19.8 - Math.sin(phase.bailScatter * Math.PI) * 24 + phase.bailScatter * 16}
              x2={7 + phase.bailScatter * 18}
              y2={-19.8 - Math.sin(phase.bailScatter * Math.PI) * 19 + phase.bailScatter * 16}
              stroke={isWicketActive ? "#FF7585" : "#E2E8F0"}
              strokeWidth="2"
              strokeLinecap="round"
            />
            {isWicketActive && (
              <circle
                cx="0"
                cy="-11"
                r={8 + phase.bailScatter * 18}
                fill="none"
                stroke="#FF3B4E"
                strokeWidth="2"
                opacity={Math.max(0, 1 - phase.bailScatter)}
              />
            )}
          </g>

          <g transform={`translate(290, ${strikerY}) scale(1.06)`}>
            <ellipse cx="5" cy="18" rx="14" ry="4.5" fill="rgba(0,0,0,0.5)" />
            <line x1="-4.5" y1="3" x2="-7" y2="17" stroke="#F1F5F9" strokeWidth="4.6" strokeLinecap="round" />
            <line x1="4.5" y1="3" x2="7" y2="17" stroke="#CBD5E1" strokeWidth="4.6" strokeLinecap="round" />
            <path d="M-8,-15 L8,-15 L6.5,4 L-6.5,4 Z" fill={batAccent} />
            <g transform={`translate(6, -9) rotate(${batSwingAngle})`}>
              <line x1="0" y1="0" x2="7" y2="9" stroke={batAccent} strokeWidth="3.2" strokeLinecap="round" />
              <line x1="7" y1="9" x2="18" y2="21" stroke="#DFB474" strokeWidth="4.4" strokeLinecap="round" />
            </g>
            <line x1="-7" y1="-11" x2="-2" y2="-2" stroke={batAccent} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="0" cy="-22" r="5.6" fill={batSecondary} />
            <path d="M-3,-20 L5.8,-19.5" stroke="#0F172A" strokeWidth="1.9" strokeLinecap="round" />
            <rect x={-batterPillW / 2 - 4} y="-49" width={batterPillW + 8} height="15" rx="4" fill="rgba(9,12,16,0.92)" stroke="rgba(255,255,255,0.18)" strokeWidth="0.6" />
            <text x="0" y="-38.5" textAnchor="middle" fill="#F8FAFC" fontSize="9.5" fontWeight="600" fontFamily="var(--font-plus-jakarta-sans), sans-serif">
              {batterLabel}
            </text>
          </g>

          <g transform={`translate(324, ${308 - keeperRiseOffset}) scale(0.98)`}>
            <ellipse cx="4" cy="14" rx="15" ry="4.2" fill="rgba(0,0,0,0.48)" />
            <line x1="-6" y1="2" x2="-10" y2="12" stroke={bowlSecondary} strokeWidth="3.8" strokeLinecap="round" />
            <line x1="6" y1="2" x2="10" y2="12" stroke={bowlSecondary} strokeWidth="3.8" strokeLinecap="round" />
            <path d="M-8,-10 L8,-10 L7,4 L-7,4 Z" fill={bowlAccent} />
            <circle cx="-11" cy="-2" r="3" fill="#F1F5F9" />
            <circle cx="11" cy="-2" r="3" fill="#F1F5F9" />
            <circle cx="0" cy="-16" r="5" fill="#D5A684" />
            <path d="M-5,-17 A5,5 0 0 1 5,-17 Z" fill={bowlSecondary} />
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
                r={spec.isBoundary || spec.isWicket ? 4.4 : 3.8}
                fill={ballColor}
                stroke="#0F172A"
                strokeWidth="0.8"
                filter={
                  spec.isWicket
                    ? `url(#glow-red-${variant})`
                    : spec.isBoundary
                      ? `url(#glow-gold-${variant})`
                      : undefined
                }
              />
            </g>
          )}
        </svg>

        {vignetteClass && !reducedMotion && (
          <div
            key={`vig-${impactKey}`}
            className={`pointer-events-none absolute inset-0 ${vignetteClass}`}
            style={{
              background:
                vignetteClass === "vignette-pulse-crimson"
                  ? "radial-gradient(circle at center, transparent 42%, rgba(255,59,78,0.42) 100%)"
                  : "radial-gradient(circle at center, transparent 42%, rgba(255,176,32,0.34) 100%)",
            }}
            aria-hidden="true"
          />
        )}

        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {isSpeaking && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00E599]/40 bg-[#090C10]/90 px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase text-[#00E599]">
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

          {(["FOUR", "SIX", "WICKET"] as const).map((kind) => {
            const isActive = activeChip === kind;
            const numLabel = kind === "FOUR" ? "4" : kind === "SIX" ? "6" : "W";
            const activeStyle =
              kind === "WICKET"
                ? "border-[#FF3B4E]/75 bg-[#FF3B4E]/25 text-[#FFD5DA] shadow-[0_0_16px_-4px_rgba(255,59,78,0.85)]"
                : "border-[#FBBF24]/75 bg-[#FBBF24]/25 text-[#FEF08A] shadow-[0_0_16px_-4px_rgba(251,191,36,0.8)]";
            return (
              <button
                key={kind}
                type="button"
                onClick={() => handlePreview(kind)}
                title={`Preview ${kind} animation`}
                className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md transition cursor-pointer active:scale-[0.96] sm:px-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                  isActive
                    ? activeStyle
                    : "border-white/15 bg-[#090C10]/65 text-slate-200 hover:border-white/30 hover:bg-[#090C10]/85"
                }`}
              >
                <span className="font-mono text-[9.5px] opacity-80">{numLabel}</span>
                <span>{kind}</span>
              </button>
            );
          })}
        </div>

        {banner && (
          <div
            key={`banner-${banner.key}`}
            className={`pointer-events-none absolute top-11 right-0 left-0 mx-auto w-[calc(100%-24px)] max-w-[350px] -skew-x-6 rounded-xl border px-3.5 py-2 text-center shadow-2xl backdrop-blur-md ${
              reducedMotion ? "" : "broadcast-banner-in"
            } ${
              banner.kind === "WICKET"
                ? "border-[#FF3B4E]/65 bg-[#220B10]/92 text-[#FFE1E5] shadow-[0_0_32px_-8px_rgba(255,59,78,0.75)]"
                : banner.kind === "OVER"
                  ? "border-[#00E599]/55 bg-[#081F17]/92 text-[#D1FAE5] shadow-[0_0_28px_-8px_rgba(0,229,153,0.65)]"
                  : "border-[#FBBF24]/65 bg-[#221908]/92 text-[#FEF3C7] shadow-[0_0_32px_-8px_rgba(251,191,36,0.75)]"
            }`}
            role="status"
            aria-live="polite"
          >
            <div className="skew-x-6">
              <div className="font-display text-base font-extrabold tracking-wider uppercase sm:text-xl">
                {banner.headline}
              </div>
              <div className="truncate text-[11px] font-medium text-slate-200/90">
                {banner.subline}
              </div>
            </div>
            {!reducedMotion && (
              <div
                className={`sting-progress mt-1.5 h-[2px] w-full rounded-full ${
                  banner.kind === "WICKET"
                    ? "bg-[#FF3B4E]"
                    : banner.kind === "OVER"
                      ? "bg-[#00E599]"
                      : "bg-[#FBBF24]"
                }`}
              />
            )}
          </div>
        )}

        {effectiveBall && (
          <div className="absolute right-2.5 bottom-2.5 rounded-full border border-white/10 bg-[#090C10]/82 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-sm">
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
        aria-label="Live pitch stage"
        className={`relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111722] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] ${impactClass}`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2">
          <h2 className="text-xs font-semibold tracking-wide text-slate-200">
            Pitch View &amp; Event Animations
          </h2>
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
      aria-label="Live pitch stage"
      className={`relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111722] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] ${impactClass}`}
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
        className="flex h-11 w-full items-center justify-between px-3.5 text-left transition hover:bg-white/[0.02] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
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
      {mobileOpen && (
        <div className="border-t border-white/[0.06]">{stageBody}</div>
      )}
    </section>
  );
}

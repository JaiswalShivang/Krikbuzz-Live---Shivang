import type { BallRecord } from "@/types/krikbuzz";

export type PitchOutcomeKind =
  | "DOT_BLOCK"
  | "DOT_MISS"
  | "RUN_1"
  | "RUN_2"
  | "RUN_3"
  | "FOUR"
  | "SIX"
  | "WICKET_TIMBER"
  | "WICKET_EDGE"
  | "WIDE"
  | "NO_BALL";

export type ShotAnimationKind =
  | "DEFENSIVE"
  | "MISS"
  | "PUSH"
  | "COVER_DRIVE"
  | "LOFTED"
  | "LEAVE"
  | "EDGE"
  | "BOWLED";

export type LowerThirdAccent = "amber" | "crimson" | "neutral" | null;

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface PitchAnimationSpec {
  readonly seq: number;
  readonly outcome: PitchOutcomeKind;
  readonly shot: ShotAnimationKind;
  readonly shortTitle: string;
  readonly summaryLabel: string;
  readonly liveAnnouncement: string;
  readonly lowerThirdText: string | null;
  readonly lowerThirdAccent: LowerThirdAccent;
  readonly batterPlaysShot: boolean;
  readonly runChanges: number;
  readonly isWicket: boolean;
  readonly wicketFlash: boolean;
  readonly isBoundary: boolean;
  readonly trailStyle: "none" | "turf_amber" | "aerial_amber";
  readonly bouncePoint: Point2D;
  readonly impactPoint: Point2D;
  readonly endPoint: Point2D;
  readonly aerialPeakHeight: number;
  readonly fieldDirection: -1 | 1;
}

export interface PitchPhaseState {
  readonly elapsedSec: number;
  readonly normalizedProgress: number;
  readonly phase: "delivery" | "shot" | "resolve" | "idle";
  readonly bowlerProgress: number;
  readonly ballPosition: Point2D;
  readonly ballHeight: number;
  readonly shotProgress: number;
  readonly resolveProgress: number;
  readonly runnerOffset: number;
  readonly trailOpacity: number;
  readonly showLowerThird: boolean;
  readonly lowerThirdOpacity: number;
  readonly stumpsTiltDeg: number;
  readonly bailScatter: number;
  readonly keeperRise: number;
}

export const PITCH_DURATION_SEC = 2.2;
export const PITCH_DELIVERY_END_SEC = 0.6;
export const PITCH_SHOT_END_SEC = 1.1;
export const PITCH_RELEASE_SEC = 0.42;

export const BOWLER_STUMP_POS: Point2D = { x: 320, y: 122 };
export const STRIKER_STUMP_POS: Point2D = { x: 320, y: 274 };

export function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function easeOutQuint(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 5);
}

function clamp01(value: number): number {
  if (value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

export function deriveFieldDirection(ball: Pick<BallRecord, "seq" | "runs" | "extraType">): -1 | 1 {
  if (ball.runs === 4) {
    return 1;
  }
  if (ball.extraType === "WD") {
    return ball.seq % 2 === 0 ? 1 : -1;
  }
  return ball.seq % 2 === 0 ? 1 : -1;
}

export function mapBallToPitchAnimation(
  ball: Pick<BallRecord, "seq" | "runs" | "isWicket" | "wicketType" | "extraType">,
): PitchAnimationSpec {
  const dir = deriveFieldDirection(ball);

  if (ball.isWicket) {
    const isEdge =
      ball.wicketType === "CAUGHT" ||
      (ball.wicketType !== "BOWLED" && ball.seq % 2 === 1);
    const wicketText =
      ball.wicketType === "BOWLED"
        ? "Bowled"
        : ball.wicketType === "CAUGHT"
          ? "Caught behind"
          : ball.wicketType === "LBW"
            ? "LBW"
            : ball.wicketType === "RUN_OUT"
              ? "Run out"
              : "Out";

    return {
      seq: ball.seq,
      outcome: isEdge ? "WICKET_EDGE" : "WICKET_TIMBER",
      shot: isEdge ? "EDGE" : "BOWLED",
      shortTitle: wicketText,
      summaryLabel: `W · ${wicketText}`,
      liveAnnouncement: `Wicket, ${wicketText.toLowerCase()}.`,
      lowerThirdText: "WICKET",
      lowerThirdAccent: "crimson",
      batterPlaysShot: true,
      runChanges: 0,
      isWicket: true,
      wicketFlash: true,
      isBoundary: false,
      trailStyle: "none",
      bouncePoint: { x: 317, y: 230 },
      impactPoint: isEdge ? { x: 331, y: 266 } : { x: 320, y: 274 },
      endPoint: isEdge ? { x: 328, y: 316 } : { x: 320, y: 288 },
      aerialPeakHeight: isEdge ? 14 : 8,
      fieldDirection: dir,
    };
  }

  if (ball.extraType === "WD") {
    return {
      seq: ball.seq,
      outcome: "WIDE",
      shot: "LEAVE",
      shortTitle: "Wide ball",
      summaryLabel: "WD · Wide ball",
      liveAnnouncement: "Wide ball.",
      lowerThirdText: "WIDE",
      lowerThirdAccent: "neutral",
      batterPlaysShot: false,
      runChanges: 0,
      isWicket: false,
      wicketFlash: false,
      isBoundary: false,
      trailStyle: "none",
      bouncePoint: { x: 320 + dir * 28, y: 226 },
      impactPoint: { x: 320 + dir * 48, y: 270 },
      endPoint: { x: 320 + dir * 56, y: 318 },
      aerialPeakHeight: 8,
      fieldDirection: dir,
    };
  }

  if (ball.extraType === "NB") {
    return {
      seq: ball.seq,
      outcome: "NO_BALL",
      shot: "LEAVE",
      shortTitle: "No ball",
      summaryLabel: "NB · No ball",
      liveAnnouncement: "No ball.",
      lowerThirdText: "NO BALL",
      lowerThirdAccent: "neutral",
      batterPlaysShot: false,
      runChanges: 0,
      isWicket: false,
      wicketFlash: false,
      isBoundary: false,
      trailStyle: "none",
      bouncePoint: { x: 320 + dir * 20, y: 214 },
      impactPoint: { x: 320 + dir * 32, y: 266 },
      endPoint: { x: 320 + dir * 38, y: 316 },
      aerialPeakHeight: 16,
      fieldDirection: dir,
    };
  }

  if (ball.runs === 6) {
    const endX = dir === 1 ? 565 : 75;
    return {
      seq: ball.seq,
      outcome: "SIX",
      shot: "LOFTED",
      shortTitle: "Lofted swing",
      summaryLabel: "6 · Lofted swing",
      liveAnnouncement: "Maximum six, lofted swing.",
      lowerThirdText: "MAXIMUM · 6",
      lowerThirdAccent: "amber",
      batterPlaysShot: true,
      runChanges: 0,
      isWicket: false,
      wicketFlash: false,
      isBoundary: true,
      trailStyle: "aerial_amber",
      bouncePoint: { x: 316, y: 212 },
      impactPoint: { x: 324, y: 256 },
      endPoint: { x: endX, y: 52 },
      aerialPeakHeight: 112,
      fieldDirection: dir,
    };
  }

  if (ball.runs === 4) {
    return {
      seq: ball.seq,
      outcome: "FOUR",
      shot: "COVER_DRIVE",
      shortTitle: "Cover drive",
      summaryLabel: "4 · Cover drive",
      liveAnnouncement: "Four, cover drive.",
      lowerThirdText: "FOUR",
      lowerThirdAccent: "amber",
      batterPlaysShot: true,
      runChanges: 0,
      isWicket: false,
      wicketFlash: false,
      isBoundary: true,
      trailStyle: "turf_amber",
      bouncePoint: { x: 323, y: 238 },
      impactPoint: { x: 327, y: 258 },
      endPoint: { x: 562, y: 158 },
      aerialPeakHeight: 6,
      fieldDirection: 1,
    };
  }

  if (ball.runs === 1 || ball.runs === 2 || ball.runs === 3) {
    const outcomeMap: Record<1 | 2 | 3, PitchOutcomeKind> = {
      1: "RUN_1",
      2: "RUN_2",
      3: "RUN_3",
    };
    const endX = dir === 1 ? 450 + ball.runs * 18 : 190 - ball.runs * 18;
    const endY = 178 + (3 - ball.runs) * 14;
    return {
      seq: ball.seq,
      outcome: outcomeMap[ball.runs],
      shot: "PUSH",
      shortTitle: "Clean push",
      summaryLabel: `${ball.runs} · Clean push`,
      liveAnnouncement: `${ball.runs} run${ball.runs === 1 ? "" : "s"}, clean push into the gap.`,
      lowerThirdText: null,
      lowerThirdAccent: null,
      batterPlaysShot: true,
      runChanges: ball.runs,
      isWicket: false,
      wicketFlash: false,
      isBoundary: false,
      trailStyle: "none",
      bouncePoint: { x: 318, y: 224 },
      impactPoint: { x: 322, y: 258 },
      endPoint: { x: endX, y: endY },
      aerialPeakHeight: 10,
      fieldDirection: dir,
    };
  }

  const isMiss = ball.seq % 2 === 1;
  return {
    seq: ball.seq,
    outcome: isMiss ? "DOT_MISS" : "DOT_BLOCK",
    shot: isMiss ? "MISS" : "DEFENSIVE",
    shortTitle: isMiss ? "Play and miss" : "Solid block",
    summaryLabel: isMiss ? "0 · Play and miss" : "0 · Solid block",
    liveAnnouncement: isMiss
      ? "Dot ball, play and miss."
      : "Dot ball, forward defensive block.",
    lowerThirdText: null,
    lowerThirdAccent: null,
    batterPlaysShot: true,
    runChanges: 0,
    isWicket: false,
    wicketFlash: false,
    isBoundary: false,
    trailStyle: "none",
    bouncePoint: { x: 321, y: 228 },
    impactPoint: isMiss ? { x: 334, y: 264 } : { x: 321, y: 258 },
    endPoint: isMiss ? { x: 326, y: 318 } : { x: 326, y: 240 },
    aerialPeakHeight: 6,
    fieldDirection: dir,
  };
}

export function evaluatePitchPhase(
  spec: PitchAnimationSpec,
  elapsedSec: number,
): PitchPhaseState {
  const clamped = Math.max(0, Math.min(PITCH_DURATION_SEC, elapsedSec));
  const releasePos: Point2D = { x: 313, y: 128 };

  if (clamped < PITCH_DELIVERY_END_SEC) {
    const bowlerProgress = easeInOutCubic(
      Math.min(1, clamped / PITCH_RELEASE_SEC),
    );
    const flightSpan = PITCH_DELIVERY_END_SEC - PITCH_RELEASE_SEC;
    if (clamped < PITCH_RELEASE_SEC) {
      return {
        elapsedSec: clamped,
        normalizedProgress: clamped / PITCH_DURATION_SEC,
        phase: "delivery",
        bowlerProgress,
        ballPosition: {
          x: lerp(310, releasePos.x, bowlerProgress),
          y: lerp(88, releasePos.y, bowlerProgress),
        },
        ballHeight: 16,
        shotProgress: 0,
        resolveProgress: 0,
        runnerOffset: 0,
        trailOpacity: 0,
        showLowerThird: false,
        lowerThirdOpacity: 0,
        stumpsTiltDeg: 0,
        bailScatter: 0,
        keeperRise: 0,
      };
    }

    const flightT = (clamped - PITCH_RELEASE_SEC) / flightSpan;
    const bounceSplit = 0.62;
    if (flightT < bounceSplit) {
      const seg = flightT / bounceSplit;
      const eased = easeInOutCubic(seg);
      return {
        elapsedSec: clamped,
        normalizedProgress: clamped / PITCH_DURATION_SEC,
        phase: "delivery",
        bowlerProgress: 1,
        ballPosition: {
          x: lerp(releasePos.x, spec.bouncePoint.x, eased),
          y: lerp(releasePos.y, spec.bouncePoint.y, eased),
        },
        ballHeight: 22 * Math.sin(Math.PI * seg) * (1 - 0.35 * seg),
        shotProgress: 0,
        resolveProgress: 0,
        runnerOffset: 0,
        trailOpacity: 0,
        showLowerThird: false,
        lowerThirdOpacity: 0,
        stumpsTiltDeg: 0,
        bailScatter: 0,
        keeperRise: 0.1 * seg,
      };
    }

    const afterT = (flightT - bounceSplit) / (1 - bounceSplit);
    const easedAfter = easeOutCubic(afterT);
    return {
      elapsedSec: clamped,
      normalizedProgress: clamped / PITCH_DURATION_SEC,
      phase: "delivery",
      bowlerProgress: 1,
      ballPosition: {
        x: lerp(spec.bouncePoint.x, spec.impactPoint.x, easedAfter),
        y: lerp(spec.bouncePoint.y, spec.impactPoint.y, easedAfter),
      },
      ballHeight: 11 * Math.sin(Math.PI * afterT),
      shotProgress: 0,
      resolveProgress: 0,
      runnerOffset: 0,
      trailOpacity: 0,
      showLowerThird: false,
      lowerThirdOpacity: 0,
      stumpsTiltDeg: 0,
      bailScatter: 0,
      keeperRise: 0.1 + 0.15 * afterT,
    };
  }

  if (clamped < PITCH_SHOT_END_SEC) {
    const shotT =
      (clamped - PITCH_DELIVERY_END_SEC) /
      (PITCH_SHOT_END_SEC - PITCH_DELIVERY_END_SEC);
    const eased = easeOutCubic(shotT);
    const ballT = easeOutQuint(shotT);
    const travelEnd = spec.outcome === "SIX" ? 0.58 : 0.48;
    const ballPos: Point2D = {
      x: lerp(spec.impactPoint.x, spec.endPoint.x, ballT * travelEnd),
      y: lerp(spec.impactPoint.y, spec.endPoint.y, ballT * travelEnd),
    };
    const height =
      spec.trailStyle === "aerial_amber"
        ? spec.aerialPeakHeight * Math.sin(Math.PI * shotT * 0.65)
        : spec.aerialPeakHeight * Math.sin(Math.PI * shotT) * 0.7;

    return {
      elapsedSec: clamped,
      normalizedProgress: clamped / PITCH_DURATION_SEC,
      phase: "shot",
      bowlerProgress: 1,
      ballPosition: ballPos,
      ballHeight: Math.max(0, height),
      shotProgress: eased,
      resolveProgress: 0,
      runnerOffset:
        spec.runChanges > 0
          ? Math.sin(Math.min(1, shotT) * Math.PI * 0.45) * 0.35
          : 0,
      trailOpacity: spec.trailStyle === "none" ? 0 : Math.min(1, shotT * 1.4),
      showLowerThird: spec.lowerThirdText !== null && shotT > 0.4,
      lowerThirdOpacity:
        spec.lowerThirdText !== null ? clamp01((shotT - 0.4) / 0.6) : 0,
      stumpsTiltDeg: spec.outcome === "WICKET_TIMBER" ? 26 * easeOutQuint(shotT) : 0,
      bailScatter: spec.isWicket ? easeOutCubic(shotT) : 0,
      keeperRise:
        spec.outcome === "DOT_MISS" ||
        spec.outcome === "WIDE" ||
        spec.outcome === "NO_BALL" ||
        spec.outcome === "WICKET_EDGE"
          ? 0.25 + 0.75 * eased
          : 0.25,
    };
  }

  const resolveT =
    (clamped - PITCH_SHOT_END_SEC) / (PITCH_DURATION_SEC - PITCH_SHOT_END_SEC);
  const easedResolve = easeOutCubic(resolveT);
  const travelStart = spec.outcome === "SIX" ? 0.58 : 0.48;
  const ballFactor = lerp(travelStart, 1, easedResolve);
  const remainingArc =
    spec.trailStyle === "aerial_amber"
      ? spec.aerialPeakHeight * Math.cos(resolveT * Math.PI * 0.5) * 0.92
      : 0;

  let runnerOffset = 0;
  if (spec.runChanges > 0) {
    const runProgress = clamp01(resolveT);
    const totalLegs = spec.runChanges;
    const rawPos = runProgress * totalLegs;
    const legIndex = Math.floor(rawPos);
    const frac = rawPos - legIndex;
    const goingDown = legIndex % 2 === 0;
    runnerOffset =
      runProgress >= 1
        ? totalLegs % 2 === 1
          ? 1
          : 0
        : goingDown
          ? easeInOutCubic(frac)
          : 1 - easeInOutCubic(frac);
  }

  return {
    elapsedSec: clamped,
    normalizedProgress: clamped / PITCH_DURATION_SEC,
    phase: clamped >= PITCH_DURATION_SEC ? "idle" : "resolve",
    bowlerProgress: 1,
    ballPosition: {
      x: lerp(spec.impactPoint.x, spec.endPoint.x, ballFactor),
      y: lerp(spec.impactPoint.y, spec.endPoint.y, ballFactor),
    },
    ballHeight: Math.max(0, remainingArc),
    shotProgress: 1,
    resolveProgress: easedResolve,
    runnerOffset,
    trailOpacity:
      spec.trailStyle === "none" ? 0 : Math.max(0.2, 1 - easedResolve * 0.8),
    showLowerThird: spec.lowerThirdText !== null,
    lowerThirdOpacity: 1,
    stumpsTiltDeg:
      spec.outcome === "WICKET_TIMBER"
        ? 26 + 8 * Math.sin(easedResolve * Math.PI * 0.5)
        : 0,
    bailScatter: spec.isWicket ? 1 : 0,
    keeperRise:
      spec.outcome === "DOT_MISS" ||
      spec.outcome === "WIDE" ||
      spec.outcome === "NO_BALL" ||
      spec.outcome === "WICKET_EDGE"
        ? 1
        : 0.25,
  };
}

export interface SequenceEnqueueResult {
  readonly action: "play" | "defer" | "skip" | "ignore";
  readonly ball: BallRecord | null;
}

export class PitchSequenceController {
  private lastSeenSeq = 0;
  private activeSeq: number | null = null;
  private activeElapsedSec = 0;
  private pendingBall: BallRecord | null = null;

  getLastSeenSeq(): number {
    return this.lastSeenSeq;
  }

  getActiveSeq(): number | null {
    return this.activeSeq;
  }

  hasPending(): boolean {
    return this.pendingBall !== null;
  }

  reset(): void {
    this.lastSeenSeq = 0;
    this.activeSeq = null;
    this.activeElapsedSec = 0;
    this.pendingBall = null;
  }

  receive(
    ball: BallRecord,
    options: { isHidden: boolean; isCollapsed: boolean; reducedMotion: boolean },
  ): SequenceEnqueueResult {
    if (ball.seq <= this.lastSeenSeq) {
      return { action: "ignore", ball: null };
    }

    this.lastSeenSeq = ball.seq;

    if (options.isHidden || options.isCollapsed || options.reducedMotion) {
      this.activeSeq = ball.seq;
      this.activeElapsedSec = PITCH_DURATION_SEC;
      this.pendingBall = null;
      return { action: "skip", ball };
    }

    if (
      this.activeSeq !== null &&
      this.activeElapsedSec < PITCH_SHOT_END_SEC
    ) {
      this.pendingBall = ball;
      return { action: "defer", ball };
    }

    this.activeSeq = ball.seq;
    this.activeElapsedSec = 0;
    this.pendingBall = null;
    return { action: "play", ball };
  }

  advance(elapsedSec: number): BallRecord | null {
    this.activeElapsedSec = elapsedSec;

    if (
      this.pendingBall !== null &&
      this.activeElapsedSec >= PITCH_SHOT_END_SEC
    ) {
      const next = this.pendingBall;
      this.pendingBall = null;
      this.activeSeq = next.seq;
      this.activeElapsedSec = 0;
      return next;
    }

    if (this.activeElapsedSec >= PITCH_DURATION_SEC) {
      this.activeSeq = null;
    }

    return null;
  }
}

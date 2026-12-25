import type { BallRecord } from "@/types/krikbuzz";

export interface KineticTakeover {
  readonly id: number;
  readonly seq: number;
  readonly kind: "FOUR" | "SIX" | "WICKET" | "OVER";
  readonly headline: string;
  readonly subline: string;
  readonly metric?: string;
}

export interface HawkEyeCallbacks {
  readonly onTakeover?: (takeover: KineticTakeover | null) => void;
  readonly onTelemetryLabel?: (label: string | null) => void;
  readonly onBallReveal?: (seq: number) => void;
}

interface Spectator {
  readonly normX: number;
  readonly normY: number;
  readonly theta: number;
  readonly tier: number;
  readonly team: "batting" | "bowling" | "white" | "slate";
  readonly headR: number;
  readonly shoulderW: number;
  readonly heightOffset: number;
  readonly phase: number;
  readonly freq: number;
  readonly flashOffset: number;
}

interface StadiumFlag {
  readonly normX: number;
  readonly normY: number;
  readonly theta: number;
  readonly team: "batting" | "bowling";
  readonly phase: number;
  readonly size: number;
}

interface FielderSlot {
  readonly id: number;
  readonly normAngle: number;
  readonly normRadius: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface BrokenStump {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  height: number;
  isBail: boolean;
}

interface Point2D {
  readonly x: number;
  readonly y: number;
}

interface StadiumGeometry {
  readonly cx: number;
  readonly cy: number;
  readonly ovalRx: number;
  readonly ovalRy: number;
  readonly topY: number;
  readonly bottomY: number;
  readonly topHalfW: number;
  readonly bottomHalfW: number;
}

interface TeamKit {
  readonly jersey: string;
  readonly trim: string;
  readonly collar: string;
  readonly pants: string;
  readonly helmet: string;
  readonly flag: string;
}

interface CharacterPose {
  readonly role: "bowler" | "keeper" | "nonStriker" | "fielder";
  readonly heightPx: number;
  readonly stridePhase: number;
  readonly bowlArmAngle: number;
  readonly facingDir: number;
  readonly armsRaised: boolean;
  readonly diving: boolean;
  readonly diveDir: number;
}

const DURATION_MS = 1650;
const RELEASE_MS = 55;
const BOUNCE_MS = 175;
const CONTACT_MS = 275;
const SHOT_END_MS = 700;
const BOUNDARY_REVEAL_MS = 540;
const BANNER_START_MS = 480;
const BANNER_END_MS = 1520;

const FIELDER_SLOTS: readonly FielderSlot[] = [
  { id: 0, normAngle: -2.42, normRadius: 0.72 },
  { id: 1, normAngle: -1.62, normRadius: 0.56 },
  { id: 2, normAngle: -0.94, normRadius: 0.63 },
  { id: 3, normAngle: -0.34, normRadius: 0.75 },
  { id: 4, normAngle: 0.36, normRadius: 0.72 },
  { id: 5, normAngle: 1.02, normRadius: 0.65 },
  { id: 6, normAngle: 1.72, normRadius: 0.58 },
];

const PYRO_ANGLES: readonly number[] = [
  -2.72, -2.32, -1.92, -1.52, -1.12, -0.72, -0.34, 0.04,
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeInOutQuad(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function getTeamKit(team: string): TeamKit {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return {
      jersey: "#1D7AFC",
      trim: "#F97316",
      collar: "#FFFFFF",
      pants: "#15499F",
      helmet: "#0F3D8A",
      flag: "#2563EB",
    };
  }
  if (upper === "AUS") {
    return {
      jersey: "#FACC15",
      trim: "#0A4D2B",
      collar: "#0A4D2B",
      pants: "#14532D",
      helmet: "#0A4D2B",
      flag: "#FACC15",
    };
  }
  if (upper === "ENG") {
    return {
      jersey: "#EF4444",
      trim: "#1D4ED8",
      collar: "#FFFFFF",
      pants: "#1E3A8A",
      helmet: "#172554",
      flag: "#38BDF8",
    };
  }
  if (upper === "SA") {
    return {
      jersey: "#16A34A",
      trim: "#FACC15",
      collar: "#FACC15",
      pants: "#14532D",
      helmet: "#064E3B",
      flag: "#22C55E",
    };
  }
  if (upper === "NZ") {
    return {
      jersey: "#1E293B",
      trim: "#E2E8F0",
      collar: "#FFFFFF",
      pants: "#0F172A",
      helmet: "#0F172A",
      flag: "#94A3B8",
    };
  }
  if (upper === "PAK") {
    return {
      jersey: "#059669",
      trim: "#34D399",
      collar: "#FFFFFF",
      pants: "#065F46",
      helmet: "#064E3B",
      flag: "#10B981",
    };
  }
  return {
    jersey: "#38BDF8",
    trim: "#F8FAFC",
    collar: "#FFFFFF",
    pants: "#1E293B",
    helmet: "#0F172A",
    flag: "#38BDF8",
  };
}

function getLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return (parts[parts.length - 1] ?? fullName).toUpperCase();
}

function deriveShotAngle(ball: BallRecord): number {
  const text = `${ball.commentary ?? ""} ${ball.wicketType ?? ""}`.toLowerCase();
  const jitter = ((ball.seq * 37) % 19) - 9;
  let deg = 0;

  if (text.includes("cover") || text.includes("extra")) {
    deg = -52 + jitter;
  } else if (text.includes("point") || text.includes("cut") || text.includes("slash")) {
    deg = -92 + jitter;
  } else if (text.includes("third") || text.includes("edge") || text.includes("behind")) {
    deg = -138 + jitter;
  } else if (
    text.includes("straight") ||
    text.includes("long-on") ||
    text.includes("long-off") ||
    text.includes("down the ground")
  ) {
    deg = (ball.seq % 2 === 0 ? -18 : 18) + jitter * 0.5;
  } else if (
    text.includes("mid-wicket") ||
    text.includes("pull") ||
    text.includes("slog") ||
    text.includes("cow")
  ) {
    deg = 64 + jitter;
  } else if (
    text.includes("fine") ||
    text.includes("glance") ||
    text.includes("flick") ||
    text.includes("pad")
  ) {
    deg = 132 + jitter;
  } else {
    const fallback = [-54, -95, 58, 130, -24, 28, -134, 88];
    deg = fallback[ball.seq % fallback.length]!;
  }

  return (deg * Math.PI) / 180;
}

function deriveLengthZone(ball: BallRecord): {
  readonly label: string;
  readonly ratio: number;
} {
  const text = `${ball.commentary ?? ""} ${ball.wicketType ?? ""}`.toLowerCase();
  if (
    text.includes("yorker") ||
    ball.wicketType === "lbw" ||
    ball.wicketType === "bowled"
  ) {
    return { label: "YORKER", ratio: 0.85 };
  }
  if (text.includes("full") || text.includes("drive") || ball.runs === 4) {
    return { label: "FULL", ratio: 0.69 };
  }
  if (
    text.includes("short") ||
    text.includes("pull") ||
    text.includes("bouncer") ||
    ball.runs === 6
  ) {
    return { label: "SHORT", ratio: 0.36 };
  }
  return { label: "GOOD", ratio: 0.54 };
}

function deriveSixMeters(ball: BallRecord): number {
  return 78 + ((ball.seq * 13 + ball.runs * 5) % 24);
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function cleanSubline(text: string): string {
  return text.replace(/^\s*\d+\.\d+\s*[:\-–—]\s*/, "").trim();
}

function buildAudience(): {
  readonly spectators: readonly Spectator[];
  readonly flags: readonly StadiumFlag[];
} {
  const spectators: Spectator[] = [];
  const tierCounts = [138, 128, 114];
  const tierRadii = [
    { rx: 1.072, ry: 1.095 },
    { rx: 1.158, ry: 1.215 },
    { rx: 1.245, ry: 1.34 },
  ];

  let idx = 0;
  for (let tier = 0; tier < tierCounts.length; tier += 1) {
    const count = tierCounts[tier]!;
    const rad = tierRadii[tier]!;
    for (let i = 0; i < count; i += 1) {
      idx += 1;
      const u = i / Math.max(1, count - 1);
      const jitterT = (seededRand(idx * 4.7) - 0.5) * 0.014;
      const theta = lerp(-Math.PI * 1.02, Math.PI * 0.02, u) + jitterT;
      const jitterR = (seededRand(idx * 3.1) - 0.5) * 0.036;
      const rx = rad.rx + jitterR;
      const ry = rad.ry + jitterR;
      const pick = seededRand(idx * 7.7);
      const team =
        pick < 0.36
          ? "batting"
          : pick < 0.68
            ? "bowling"
            : pick < 0.84
              ? "white"
              : "slate";
      spectators.push({
        normX: Math.cos(theta) * rx,
        normY: Math.sin(theta) * ry,
        theta,
        tier,
        team,
        headR: 1.8 + tier * 0.22 + seededRand(idx * 2.1) * 0.55,
        shoulderW: 3.1 + tier * 0.3 + seededRand(idx * 5.9) * 0.9,
        heightOffset: (seededRand(idx * 8.3) - 0.5) * 2.4,
        phase: seededRand(idx * 5.3) * Math.PI * 2,
        freq: 9 + seededRand(idx * 6.1) * 5,
        flashOffset: seededRand(idx * 11.9) * 14,
      });
    }
  }

  const flags: StadiumFlag[] = [];
  for (let i = 0; i < 22; i += 1) {
    const u = (i + 0.5) / 22;
    const theta =
      lerp(-Math.PI * 0.98, -Math.PI * 0.02, u) +
      (seededRand(i * 9.3) - 0.5) * 0.04;
    const tierIdx = i % 3;
    const rad = tierRadii[tierIdx]!;
    flags.push({
      normX: Math.cos(theta) * (rad.rx + 0.01),
      normY: Math.sin(theta) * (rad.ry + 0.01),
      theta,
      team: i % 2 === 0 ? "batting" : "bowling",
      phase: seededRand(i * 3.7) * Math.PI * 2,
      size: 6 + (i % 3) * 1.6,
    });
  }

  return { spectators, flags };
}

export class HawkEyeEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly staticCanvas: HTMLCanvasElement;
  private readonly staticCtx: CanvasRenderingContext2D;
  private readonly callbacks: HawkEyeCallbacks;
  private readonly observer: ResizeObserver;
  private readonly spectators: readonly Spectator[];
  private readonly flags: readonly StadiumFlag[];

  private width = 640;
  private height = 345;
  private dpr = 1;
  private staticCacheKey = "";
  private rafId: number | null = null;
  private destroyed = false;
  private reducedMotion = false;

  private battingTeam = "IND";
  private bowlingTeam = "AUS";
  private lastProcessedSeq = 0;

  private activeBall: BallRecord | null = null;
  private isPreviewBall = false;
  private animStartMs = 0;
  private lastFrameMs = 0;
  private takeoverTriggeredForSeq = 0;
  private impactTriggeredForSeq = 0;
  private revealedForSeq = 0;
  private takeoverTimer: ReturnType<typeof setTimeout> | null = null;
  private takeoverId = 0;
  private activeTakeover: KineticTakeover | null = null;

  private particles: Particle[] = [];
  private brokenStumps: BrokenStump[] = [];

  private celebrationKind: "none" | "four" | "six" | "wicket" | "clap" = "none";
  private celebrationStartMs = 0;
  private celebrationAngleRad = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: HawkEyeCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context unavailable");
    }
    this.ctx = context;

    this.staticCanvas = document.createElement("canvas");
    const staticContext = this.staticCanvas.getContext("2d");
    if (!staticContext) {
      throw new Error("Offscreen Canvas 2D context unavailable");
    }
    this.staticCtx = staticContext;

    this.callbacks = callbacks;
    const audience = buildAudience();
    this.spectators = audience.spectators;
    this.flags = audience.flags;

    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.drawFrame(performance.now());
  }

  resetSequence(): void {
    this.lastProcessedSeq = 0;
    this.activeBall = null;
    this.isPreviewBall = false;
    this.particles = [];
    this.brokenStumps = [];
    this.celebrationKind = "none";
    this.takeoverTriggeredForSeq = 0;
    this.impactTriggeredForSeq = 0;
    this.revealedForSeq = 0;
    this.clearTakeover();
    this.callbacks.onTelemetryLabel?.(null);
  }

  setTeams(battingTeam: string, bowlingTeam: string): void {
    if (this.battingTeam === battingTeam && this.bowlingTeam === bowlingTeam) {
      return;
    }
    this.battingTeam = battingTeam;
    this.bowlingTeam = bowlingTeam;
    this.ensureStaticLayer();
  }

  updateBallCommentary(seq: number, commentary: string): void {
    const cleaned = cleanSubline(commentary);
    if (!cleaned) {
      return;
    }
    if (this.activeBall && this.activeBall.seq === seq) {
      this.activeBall = { ...this.activeBall, commentary: cleaned };
    }
    if (
      this.activeTakeover &&
      this.activeTakeover.seq === seq &&
      this.activeTakeover.kind !== "OVER"
    ) {
      const updated: KineticTakeover = {
        ...this.activeTakeover,
        subline: cleaned,
      };
      this.activeTakeover = updated;
      this.callbacks.onTakeover?.(updated);
    }
  }

  triggerBall(ball: BallRecord, skipAnimation = false, isPreview = false): void {
    if (!isPreview && ball.seq <= this.lastProcessedSeq) {
      return;
    }
    if (
      !isPreview &&
      this.activeBall &&
      !this.isPreviewBall &&
      this.revealedForSeq !== this.activeBall.seq
    ) {
      const prevSeq = this.activeBall.seq;
      this.revealedForSeq = prevSeq;
      this.callbacks.onBallReveal?.(prevSeq);
    }
    this.clearTakeover();
    if (!isPreview) {
      this.lastProcessedSeq = ball.seq;
    }
    this.activeBall = ball;
    this.isPreviewBall = isPreview;
    this.animStartMs = performance.now();
    this.particles = [];
    this.brokenStumps = [];
    this.celebrationKind = "none";
    this.takeoverTriggeredForSeq = skipAnimation ? ball.seq : 0;
    this.impactTriggeredForSeq = skipAnimation ? ball.seq : 0;
    if (skipAnimation && !isPreview) {
      this.revealedForSeq = ball.seq;
    }

    const zone = deriveLengthZone(ball);
    const speedKph = 132 + ((ball.seq * 7) % 16);
    this.callbacks.onTelemetryLabel?.(
      `${speedKph} KM/H · ${zone.label} · ${getLastName(ball.bowler)}`,
    );

    if (!skipAnimation && this.reducedMotion) {
      this.spawnImpactEffects(ball, this.animStartMs);
      this.triggerTakeoverBanner(ball);
      if (!isPreview) {
        this.emitReveal(ball.seq);
      }
    }

    this.drawFrame(performance.now());
  }

  private emitReveal(seq: number): void {
    if (this.isPreviewBall || this.revealedForSeq === seq) {
      return;
    }
    this.revealedForSeq = seq;
    this.callbacks.onBallReveal?.(seq);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.clearTakeover();
    this.observer.disconnect();
    document.removeEventListener("visibilitychange", this.handleVisibility);
  }

  private clearTakeover(): void {
    if (this.takeoverTimer) {
      clearTimeout(this.takeoverTimer);
      this.takeoverTimer = null;
    }
    this.activeTakeover = null;
    this.callbacks.onTakeover?.(null);
  }

  private getStadiumGeometry(): StadiumGeometry {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.625;
    const ovalRy = w < 520 ? h * 0.39 : h * 0.415;
    const ovalRx = Math.min(w < 520 ? w * 0.455 : w * 0.485, ovalRy * 2.95);
    const topY = cy - ovalRy * 0.36;
    const bottomY = cy + ovalRy * (w < 520 ? 0.25 : 0.3);
    const topHalfW = Math.min(48, Math.max(22, ovalRx * 0.072));
    const bottomHalfW = Math.min(82, Math.max(36, ovalRx * 0.138));
    return { cx, cy, ovalRx, ovalRy, topY, bottomY, topHalfW, bottomHalfW };
  }

  private buildTakeover(ball: BallRecord, id: number): KineticTakeover | null {
    const realCommentary = ball.commentary ? cleanSubline(ball.commentary) : "";

    if (ball.isWicket) {
      const modeLabel = (ball.wicketType ?? "OUT").toUpperCase();
      const fallback = `${ball.batter.toUpperCase()} · ${modeLabel} b ${ball.bowler.toUpperCase()}`;
      return {
        id,
        seq: ball.seq,
        kind: "WICKET",
        headline: "WICKET!",
        subline: realCommentary || fallback,
        metric: "OUT",
      };
    }

    if (ball.runs === 6) {
      const meters = deriveSixMeters(ball);
      const fallback = `${ball.batter.toUpperCase()} launches ${ball.bowler.toUpperCase()} into the stands`;
      return {
        id,
        seq: ball.seq,
        kind: "SIX",
        headline: "MAXIMUM · SIX",
        subline: realCommentary || fallback,
        metric: `${meters} METRES`,
      };
    }

    if (ball.runs === 4) {
      const fallback = `${ball.batter.toUpperCase()} beats the diving fielder to the rope`;
      return {
        id,
        seq: ball.seq,
        kind: "FOUR",
        headline: "FOUR · BOUNDARY",
        subline: realCommentary || fallback,
        metric: "FOUR",
      };
    }

    if (ball.isLegal && ball.ballInOver === 6) {
      return {
        id,
        seq: ball.seq,
        kind: "OVER",
        headline: `OVER ${ball.over + 1} COMPLETE`,
        subline: `${this.battingTeam} VS ${this.bowlingTeam}`,
      };
    }

    return null;
  }

  private triggerTakeoverBanner(ball: BallRecord): void {
    if (this.takeoverTriggeredForSeq === ball.seq) {
      return;
    }
    this.takeoverTriggeredForSeq = ball.seq;
    this.takeoverId += 1;
    const takeover = this.buildTakeover(ball, this.takeoverId);
    if (!takeover) {
      return;
    }
    if (this.takeoverTimer) {
      clearTimeout(this.takeoverTimer);
    }
    this.activeTakeover = takeover;
    this.callbacks.onTakeover?.(takeover);
    this.takeoverTimer = setTimeout(() => {
      this.activeTakeover = null;
      this.callbacks.onTakeover?.(null);
      this.takeoverTimer = null;
    }, BANNER_END_MS - BANNER_START_MS);
  }

  private spawnImpactEffects(ball: BallRecord, now: number): void {
    if (this.impactTriggeredForSeq === ball.seq) {
      return;
    }
    this.impactTriggeredForSeq = ball.seq;
    const g = this.getStadiumGeometry();
    const angle = deriveShotAngle(ball);
    this.celebrationAngleRad = angle - Math.PI / 2;

    if (ball.runs === 4) {
      this.celebrationKind = "four";
      this.celebrationStartMs = now;
      const ix = g.cx + Math.sin(angle) * g.ovalRx * 0.94;
      const iy = g.cy - Math.cos(angle) * g.ovalRy * 0.94;
      for (let i = 0; i < 22; i += 1) {
        const a = seededRand(ball.seq + i * 2.7) * Math.PI * 2;
        const sp = 35 + seededRand(ball.seq + i * 4.3) * 90;
        this.particles.push({
          x: ix,
          y: iy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 24,
          life: 0,
          maxLife: 0.5 + seededRand(i * 1.9) * 0.38,
          size: 1.8 + seededRand(i * 3.1) * 2,
          color: i % 3 === 0 ? "#FDE047" : i % 2 === 0 ? "#7DD3FC" : "#38BDF8",
          gravity: 115,
        });
      }
      return;
    }

    if (ball.runs === 6) {
      this.celebrationKind = "six";
      this.celebrationStartMs = now;
      for (const pa of PYRO_ANGLES) {
        const px = g.cx + Math.cos(pa) * g.ovalRx * 0.97;
        const py = g.cy + Math.sin(pa) * g.ovalRy * 0.97;
        for (let i = 0; i < 10; i += 1) {
          const spread = (seededRand(ball.seq + pa * 10 + i) - 0.5) * 44;
          const lift = 68 + seededRand(i * 5.7 + pa * 13) * 112;
          this.particles.push({
            x: px,
            y: py,
            vx: spread,
            vy: -lift,
            life: 0,
            maxLife: 0.72 + seededRand(i * 2.3) * 0.5,
            size: 1.8 + seededRand(i * 4.1) * 2.2,
            color: i % 4 === 0 ? "#FFFFFF" : i % 2 === 0 ? "#F5B700" : "#FB8500",
            gravity: 120,
          });
        }
      }
      return;
    }

    if (ball.isWicket) {
      this.celebrationKind = "wicket";
      this.celebrationStartMs = now;
      const sx = g.cx;
      const sy = g.bottomY - 4;
      const isDirectTimber =
        ball.wicketType === "bowled" ||
        ball.wicketType === "lbw" ||
        !ball.wicketType;

      if (isDirectTimber) {
        this.brokenStumps = [
          { x: -6, y: 0, vx: -62, vy: -102, angle: 0, vAngle: -9.5, height: 18, isBail: false },
          { x: 0, y: 0, vx: 14, vy: -132, angle: 0, vAngle: 12, height: 18, isBail: false },
          { x: 6, y: 0, vx: 66, vy: -88, angle: 0, vAngle: 8.5, height: 18, isBail: false },
          { x: -3, y: -18, vx: -98, vy: -150, angle: 0, vAngle: -16.5, height: 7, isBail: true },
          { x: 3, y: -18, vx: 102, vy: -156, angle: 0, vAngle: 17.5, height: 7, isBail: true },
        ];
      }

      for (let i = 0; i < 22; i += 1) {
        const a = seededRand(ball.seq + i * 3.3) * Math.PI * 2;
        const sp = 38 + seededRand(ball.seq + i * 6.1) * 98;
        this.particles.push({
          x: sx,
          y: sy - 10,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 38,
          life: 0,
          maxLife: 0.55 + seededRand(i * 2.9) * 0.4,
          size: 1.8 + seededRand(i * 3.7) * 2,
          color: i % 3 === 0 ? "#FCA5A5" : "#D91636",
          gravity: 135,
        });
      }
      return;
    }

    if (ball.runs >= 1 && ball.runs <= 3) {
      this.celebrationKind = "clap";
      this.celebrationStartMs = now;
    }
  }

  private handleVisibility = (): void => {
    if (document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      return;
    }
    this.lastFrameMs = performance.now();
    this.startLoop();
  };

  private startLoop(): void {
    if (this.destroyed || this.rafId !== null) {
      return;
    }
    const tick = (now: number) => {
      if (this.destroyed) {
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.stepPhysics(dt, now);
      this.drawFrame(now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepPhysics(dt: number, now: number): void {
    if (this.activeBall && !this.reducedMotion) {
      const elapsed = now - this.animStartMs;
      const isBoundary =
        !this.activeBall.isWicket &&
        (this.activeBall.runs === 4 || this.activeBall.runs === 6);
      const revealAtMs = isBoundary ? BOUNDARY_REVEAL_MS : CONTACT_MS;

      if (this.activeBall.isWicket && elapsed >= CONTACT_MS) {
        this.spawnImpactEffects(this.activeBall, now);
      } else if (
        !this.activeBall.isWicket &&
        this.activeBall.runs > 0 &&
        elapsed >= (isBoundary ? BOUNDARY_REVEAL_MS : CONTACT_MS + 140)
      ) {
        this.spawnImpactEffects(this.activeBall, now);
      }

      if (elapsed >= revealAtMs) {
        this.emitReveal(this.activeBall.seq);
      }

      if (elapsed >= BANNER_START_MS && elapsed < BANNER_END_MS) {
        this.triggerTakeoverBanner(this.activeBall);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }

    for (const s of this.brokenStumps) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 320 * dt;
      s.angle += s.vAngle * dt;
      if (s.y > 10) {
        s.y = 10;
        s.vy *= -0.35;
        s.vx *= 0.65;
        s.vAngle *= 0.6;
      }
    }

    if (
      this.celebrationKind !== "none" &&
      now - this.celebrationStartMs > 1320
    ) {
      this.celebrationKind = "none";
    }
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    this.ensureStaticLayer();
  }

  private ensureStaticLayer(): void {
    const key = `${Math.round(this.width)}x${Math.round(this.height)}@${this.dpr}:${this.battingTeam}:${this.bowlingTeam}`;
    if (this.staticCacheKey === key) {
      return;
    }
    this.staticCacheKey = key;

    const w = this.width;
    const h = this.height;
    this.staticCanvas.width = Math.round(w * this.dpr);
    this.staticCanvas.height = Math.round(h * this.dpr);

    const ctx = this.staticCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const g = this.getStadiumGeometry();

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#080E18");
    sky.addColorStop(0.45, "#0D1726");
    sky.addColorStop(1, "#080E18");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const tierColors = ["#0F1828", "#0D1524", "#0B121E"];
    for (let t = 2; t >= 0; t -= 1) {
      const rx = g.ovalRx * (1.09 + t * 0.09);
      const ry = g.ovalRy * (1.12 + t * 0.13);
      ctx.beginPath();
      ctx.ellipse(g.cx, g.cy, rx, ry, 0, Math.PI * 0.96, Math.PI * 2.04);
      ctx.fillStyle = tierColors[t]!;
      ctx.fill();
      ctx.strokeStyle = t < 2 ? "rgba(56,189,248,0.22)" : "rgba(255,255,255,0.08)";
      ctx.lineWidth = t < 2 ? 1.5 : 1;
      ctx.stroke();
    }

    const towers: readonly Point2D[] = [
      { x: w * 0.07, y: 8 },
      { x: w * 0.28, y: 4 },
      { x: w * 0.72, y: 4 },
      { x: w * 0.93, y: 8 },
    ];
    for (const tw of towers) {
      const grad = ctx.createRadialGradient(tw.x, tw.y, 4, tw.x, tw.y, h * 0.98);
      grad.addColorStop(0, "rgba(226,238,255,0.08)");
      grad.addColorStop(1, "rgba(5,8,13,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tw.x - 14, tw.y);
      ctx.lineTo(tw.x + 14, tw.y);
      ctx.lineTo(g.cx + (g.cx - tw.x) * 0.24 + w * 0.17, g.cy + g.ovalRy * 0.35);
      ctx.lineTo(g.cx + (g.cx - tw.x) * 0.24 - w * 0.17, g.cy + g.ovalRy * 0.35);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(248,250,252,0.88)";
      ctx.beginPath();
      ctx.arc(tw.x, tw.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const batKit = getTeamKit(this.battingTeam);
    const bowlKit = getTeamKit(this.bowlingTeam);
    for (const s of this.spectators) {
      const x = g.cx + s.normX * g.ovalRx;
      const y = g.cy + s.normY * g.ovalRy + s.heightOffset;
      const color =
        s.team === "batting"
          ? batKit.flag
          : s.team === "bowling"
            ? bowlKit.flag
            : s.team === "white"
              ? "#E2E8F0"
              : "#475569";

      ctx.globalAlpha = 0.62 + s.tier * 0.1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, s.headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        x,
        y + s.headR * 1.15,
        s.shoulderW * 0.52,
        s.headR * 0.72,
        0,
        Math.PI,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, g.ovalRx, g.ovalRy, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = "#0A2218";
    ctx.fillRect(0, 0, w, h);

    const stripeCount = 14;
    const stripeH = (g.ovalRy * 2) / stripeCount;
    for (let i = 0; i < stripeCount; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = "#0E2D20";
        ctx.fillRect(
          g.cx - g.ovalRx,
          g.cy - g.ovalRy + i * stripeH,
          g.ovalRx * 2,
          stripeH,
        );
      }
    }

    const turfGlow = ctx.createRadialGradient(
      g.cx,
      g.cy - g.ovalRy * 0.08,
      16,
      g.cx,
      g.cy,
      g.ovalRx * 0.92,
    );
    turfGlow.addColorStop(0, "rgba(32,96,64,0.34)");
    turfGlow.addColorStop(0.7, "rgba(8,30,20,0.08)");
    turfGlow.addColorStop(1, "rgba(4,9,8,0.58)");
    ctx.fillStyle = turfGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, g.ovalRx * 0.56, g.ovalRy * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, g.ovalRx * 0.94, g.ovalRy * 0.94, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    const interpHalfW = (t: number) => g.topHalfW + (g.bottomHalfW - g.topHalfW) * t;
    const interpY = (t: number) => g.topY + (g.bottomY - g.topY) * t;

    ctx.beginPath();
    ctx.moveTo(g.cx - g.topHalfW, g.topY);
    ctx.lineTo(g.cx + g.topHalfW, g.topY);
    ctx.lineTo(g.cx + g.bottomHalfW, g.bottomY);
    ctx.lineTo(g.cx - g.bottomHalfW, g.bottomY);
    ctx.closePath();
    const clayGrad = ctx.createLinearGradient(0, g.topY, 0, g.bottomY);
    clayGrad.addColorStop(0, "rgba(182,152,114,0.52)");
    clayGrad.addColorStop(0.5, "rgba(202,172,132,0.62)");
    clayGrad.addColorStop(1, "rgba(170,140,102,0.56)");
    ctx.fillStyle = clayGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.32)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const zones: readonly { label: string; start: number; end: number; fill: string }[] = [
      { label: "SHORT", start: 0.16, end: 0.42, fill: "rgba(15,23,42,0.16)" },
      { label: "GOOD", start: 0.42, end: 0.66, fill: "rgba(199,243,107,0.11)" },
      { label: "FULL", start: 0.66, end: 0.82, fill: "rgba(56,189,248,0.14)" },
      { label: "YORKER", start: 0.82, end: 0.94, fill: "rgba(240,91,102,0.18)" },
    ];

    for (const z of zones) {
      const y1 = interpY(z.start);
      const y2 = interpY(z.end);
      const hw1 = interpHalfW(z.start);
      const hw2 = interpHalfW(z.end);
      ctx.beginPath();
      ctx.moveTo(g.cx - hw1, y1);
      ctx.lineTo(g.cx + hw1, y1);
      ctx.lineTo(g.cx + hw2, y2);
      ctx.lineTo(g.cx - hw2, y2);
      ctx.closePath();
      ctx.fillStyle = z.fill;
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(g.cx - hw1, y1);
      ctx.lineTo(g.cx + hw1, y1);
      ctx.stroke();

      ctx.fillStyle = "rgba(243,246,250,0.7)";
      ctx.font = "700 8px monospace";
      ctx.textAlign = "right";
      ctx.fillText(z.label, g.cx - hw2 - 16, (y1 + y2) * 0.5 + 3);
    }

    const popTopY = interpY(0.08);
    const popTopHW = interpHalfW(0.08) * 1.15;
    const popBotY = interpY(0.92);
    const popBotHW = interpHalfW(0.92) * 1.15;
    ctx.strokeStyle = "rgba(255,255,255,0.62)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(g.cx - popTopHW, popTopY);
    ctx.lineTo(g.cx + popTopHW, popTopY);
    ctx.moveTo(g.cx - popBotHW, popBotY);
    ctx.lineTo(g.cx + popBotHW, popBotY);
    ctx.stroke();

    ctx.restore();
  }

  private drawFrame(now: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.drawImage(this.staticCanvas, 0, 0, w, h);

    const g = this.getStadiumGeometry();
    const elapsedMs =
      this.reducedMotion || !this.activeBall
        ? DURATION_MS
        : clamp(now - this.animStartMs, 0, DURATION_MS);

    this.drawDynamicAudienceOverlay(ctx, g, now);
    this.drawLedPerimeter(ctx, g, now);

    if (this.celebrationKind === "wicket") {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(g.cx, g.cy, g.ovalRx, g.ovalRy, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "rgba(4,6,10,0.42)";
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    this.drawActiveAction(ctx, g, w, h, elapsedMs, now);
    this.drawParticles(ctx);

    ctx.restore();
  }

  private drawDynamicAudienceOverlay(
    ctx: CanvasRenderingContext2D,
    g: StadiumGeometry,
    now: number,
  ): void {
    const batKit = getTeamKit(this.battingTeam);
    const bowlKit = getTeamKit(this.bowlingTeam);
    const tSec = now * 0.001;
    const celebElapsed = (now - this.celebrationStartMs) * 0.001;

    if (this.celebrationKind !== "none") {
      const fasciaColor =
        this.celebrationKind === "wicket"
          ? Math.sin(tSec * 20) > 0
            ? "#D91636"
            : "#FDA4AF"
          : this.celebrationKind === "six"
            ? Math.sin(tSec * 18) > 0
              ? "#F5B700"
              : "#FB8500"
            : this.celebrationKind === "four"
              ? "#22D3EE"
              : "rgba(34,211,238,0.45)";
      for (let t = 0; t < 2; t += 1) {
        const rx = g.ovalRx * (1.09 + t * 0.09);
        const ry = g.ovalRy * (1.12 + t * 0.13);
        ctx.beginPath();
        ctx.ellipse(g.cx, g.cy, rx, ry, 0, Math.PI * 0.96, Math.PI * 2.04);
        ctx.strokeStyle = fasciaColor;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      if (this.celebrationKind === "six" || this.celebrationKind === "four") {
        ctx.fillStyle =
          this.celebrationKind === "six"
            ? "rgba(199,243,107,0.08)"
            : "rgba(56,189,248,0.05)";
        ctx.fillRect(0, 0, this.width, this.height * 0.48);
      }

      for (const s of this.spectators) {
        let jumpY = 0;
        let active = false;

        if (this.celebrationKind === "four") {
          const w1 = this.celebrationAngleRad + (celebElapsed - 0.05) * 3.1;
          const w2 = this.celebrationAngleRad - (celebElapsed - 0.05) * 3.1;
          const d = Math.min(angleDiff(s.theta, w1), angleDiff(s.theta, w2));
          if (d < 0.62) {
            const factor = 1 - d / 0.62;
            jumpY = -factor * 8.4;
            active = factor > 0.22;
          }
        } else if (this.celebrationKind === "six") {
          jumpY = -Math.abs(Math.sin(tSec * s.freq + s.phase)) * 8.6;
          active = true;
        } else if (this.celebrationKind === "wicket") {
          if (s.team === "bowling") {
            jumpY = -Math.abs(Math.sin(tSec * s.freq + s.phase)) * 7.8;
            active = true;
          }
        } else if (this.celebrationKind === "clap") {
          jumpY = -Math.abs(Math.sin(tSec * 7 + s.phase)) * 2.5;
          active = (s.phase * 10) % 2 > 1;
        }

        if (!active) {
          continue;
        }

        const x = g.cx + s.normX * g.ovalRx;
        const y = g.cy + s.normY * g.ovalRy + s.heightOffset + jumpY;
        const color =
          s.team === "batting"
            ? batKit.flag
            : s.team === "bowling"
              ? bowlKit.flag
              : s.team === "white"
                ? "#E2E8F0"
                : "#94A3B8";

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, s.headR, 0, Math.PI * 2);
        ctx.fill();

        if (this.celebrationKind !== "clap") {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(x - s.shoulderW * 0.42, y + 1);
          ctx.lineTo(x - s.shoulderW * 0.68, y - s.headR * 2.2);
          ctx.moveTo(x + s.shoulderW * 0.42, y + 1);
          ctx.lineTo(x + s.shoulderW * 0.68, y - s.headR * 2.2);
          ctx.stroke();
        }
      }
    }

    for (const s of this.spectators) {
      const flashCycle = (tSec * 0.8 + s.flashOffset) % 14;
      if (flashCycle < 0.1 || (this.celebrationKind === "six" && flashCycle < 0.34)) {
        const x = g.cx + s.normX * g.ovalRx;
        const y = g.cy + s.normY * g.ovalRy + s.heightOffset - 1.5;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const flag of this.flags) {
      const fx = g.cx + flag.normX * g.ovalRx;
      const fy = g.cy + flag.normY * g.ovalRy;
      const speed =
        this.celebrationKind === "six" || this.celebrationKind === "four"
          ? 14
          : this.celebrationKind === "wicket"
            ? 12
            : 4.2;
      const sway = Math.sin(tSec * speed + flag.phase) * 0.4;
      const poleH = flag.size * 1.9;
      const color = flag.team === "batting" ? batKit.flag : bowlKit.flag;

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(sway);
      ctx.strokeStyle = "rgba(255,255,255,0.52)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -poleH);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -poleH);
      ctx.lineTo(flag.size * 1.2, -poleH + flag.size * 0.38);
      ctx.lineTo(0, -poleH + flag.size * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawLedPerimeter(
    ctx: CanvasRenderingContext2D,
    g: StadiumGeometry,
    now: number,
  ): void {
    const t = now * 0.001;
    let ringColor = "rgba(245,183,0,0.34)";
    let lineWidth = 2.2;

    if (this.celebrationKind === "four") {
      ringColor = "#22D3EE";
      lineWidth = 3.2;
    } else if (this.celebrationKind === "six") {
      ringColor = Math.sin(t * 18) > 0 ? "#F5B700" : "#FB8500";
      lineWidth = 3.8;
    } else if (this.celebrationKind === "wicket") {
      ringColor = Math.sin(t * 20) > 0 ? "#D91636" : "#FDA4AF";
      lineWidth = 3.8;
    }

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, g.ovalRx, g.ovalRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (this.celebrationKind === "four") {
      const elapsed = now - this.celebrationStartMs;
      const arcSpan = clamp(elapsed / 700, 0, 1) * Math.PI * 0.9;
      ctx.strokeStyle = "#FDE047";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(
        g.cx,
        g.cy,
        g.ovalRx,
        g.ovalRy,
        0,
        this.celebrationAngleRad - arcSpan,
        this.celebrationAngleRad + arcSpan,
      );
      ctx.stroke();
    } else if (this.celebrationKind === "none") {
      const sweep = (t * 0.65) % (Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.46)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(g.cx, g.cy, g.ovalRx, g.ovalRy, 0, sweep, sweep + 0.35);
      ctx.stroke();
    }
  }

  private drawActiveAction(
    ctx: CanvasRenderingContext2D,
    g: StadiumGeometry,
    w: number,
    h: number,
    elapsedMs: number,
    now: number,
  ): void {
    const ball = this.activeBall;
    const isBroken = this.brokenStumps.length > 0;
    const batKit = getTeamKit(this.battingTeam);
    const bowlKit = getTeamKit(this.bowlingTeam);
    const scale = clamp(h / 345, 0.72, 1.05);

    this.drawStumpsWireframe(ctx, g.cx, g.topY + 2, 11, false);

    const shotAngle = ball ? deriveShotAngle(ball) : 0;
    const targetEnd = ball
      ? this.computeBallTargetPoint(g, ball, shotAngle)
      : { x: g.cx, y: g.bottomY };
    const shotDx = targetEnd.x - g.cx;
    const hasShot = Boolean(ball && !ball.isWicket && ball.runs > 0);
    const isRunSwap = Boolean(
      ball && !ball.isWicket && ball.runs >= 1 && ball.runs <= 3,
    );

    const runUpT = ball ? easeInOutQuad(clamp(elapsedMs / 210, 0, 1)) : 1;
    const swapT = isRunSwap
      ? easeInOutQuad(clamp((elapsedMs - 290) / 650, 0, 1))
      : 0;

    const chaseIds =
      ball && hasShot
        ? this.pickChasingFielders(g, targetEnd, ball.runs >= 4 ? 2 : 1)
        : [];

    for (const slot of FIELDER_SLOTS) {
      const baseX = g.cx + Math.sin(slot.normAngle) * g.ovalRx * slot.normRadius;
      const baseY = g.cy - Math.cos(slot.normAngle) * g.ovalRy * slot.normRadius;
      let fx = baseX;
      let fy = baseY;
      let diving = false;
      let diveDir = 1;
      let sprinting = false;
      const isLead = chaseIds[0] === slot.id;

      if (ball && chaseIds.includes(slot.id)) {
        const sprintT = easeOutCubic(clamp((elapsedMs - 290) / 430, 0, 1));
        const interceptRatio =
          ball.runs === 6 ? 0.94 : ball.runs === 4 ? 0.88 : 0.82;
        const ix = lerp(g.cx, targetEnd.x, interceptRatio);
        const iy = lerp(g.bottomY - 6, targetEnd.y, interceptRatio);
        const pull = isLead ? 0.92 : 0.5;
        fx = lerp(baseX, ix, sprintT * pull);
        fy = lerp(baseY, iy, sprintT * pull);
        sprinting = elapsedMs > 290 && elapsedMs < 920;
        if (ball.runs === 4 && isLead && elapsedMs > 510 && elapsedMs < 960) {
          diving = true;
          diveDir = fx >= baseX ? 1 : -1;
        }
      }

      const depthRatio = clamp((fy - g.topY) / Math.max(1, h - g.topY), 0, 1);
      const fielderH = (22 + depthRatio * 6) * scale;

      this.drawCharacter(ctx, fx, fy, bowlKit, {
        role: "fielder",
        heightPx: fielderH,
        stridePhase: sprinting ? (elapsedMs * 0.022) : 0,
        bowlArmAngle: 0,
        facingDir: fx <= g.cx ? 1 : -1,
        armsRaised: this.celebrationKind === "wicket" && elapsedMs > 460,
        diving,
        diveDir,
      });
    }

    const bowlerX = g.cx - g.topHalfW * 0.5;
    const bowlerY = lerp(g.topY - 14, g.topY + 8, runUpT);
    const bowlArmAngle =
      ball && elapsedMs < 240
        ? lerp(0, Math.PI * 2.15, clamp(elapsedMs / 210, 0, 1))
        : 0.25;
    this.drawCharacter(ctx, bowlerX, bowlerY, bowlKit, {
      role: "bowler",
      heightPx: 30 * scale,
      stridePhase: ball && elapsedMs < 210 ? elapsedMs * 0.036 : 0,
      bowlArmAngle,
      facingDir: 1,
      armsRaised: this.celebrationKind === "wicket" && elapsedMs > 320,
      diving: false,
      diveDir: 1,
    });

    const nonStrikerX = g.cx + g.topHalfW * 1.04;
    const nonStrikerY = lerp(g.topY + 12, g.bottomY - 12, swapT);
    this.drawCharacter(ctx, nonStrikerX, nonStrikerY, batKit, {
      role: "nonStriker",
      heightPx: 29 * scale,
      stridePhase: isRunSwap && elapsedMs > 290 && elapsedMs < 960 ? elapsedMs * 0.028 : 0,
      bowlArmAngle: 0,
      facingDir: -1,
      armsRaised: false,
      diving: false,
      diveDir: 1,
    });

    this.drawStumpsWireframe(ctx, g.cx, g.bottomY + 2, 18, isBroken);

    const strikerOffsetX = -15 * scale;
    const strikerX = lerp(g.cx + strikerOffsetX, g.cx + 12 * scale, swapT);
    const strikerY = lerp(g.bottomY + 2, g.topY + 18, swapT);
    const swingSide = Math.abs(shotDx) < 10 ? 0 : shotDx < 0 ? -1 : 1;
    const swingT =
      ball && elapsedMs >= 195
        ? easeOutCubic(clamp((elapsedMs - 195) / 160, 0, 1))
        : 0;

    this.drawSideOnBatsman(
      ctx,
      strikerX,
      strikerY,
      batKit,
      39 * scale,
      ball,
      swingT,
      swingSide,
      isRunSwap && elapsedMs > 290 && elapsedMs < 960 ? elapsedMs * 0.028 : 0,
      shotAngle,
      elapsedMs,
    );

    const isKeeperDive = Boolean(
      ball?.isWicket &&
        (ball.wicketType === "caught" || ball.wicketType === "caught behind"),
    );
    const keeperX =
      g.cx +
      (isKeeperDive
        ? Math.sin(clamp((elapsedMs - 255) / 260, 0, 1) * Math.PI) * 22
        : ball?.extraType === "WD"
          ? 20
          : 0);
    const keeperY = Math.min(h - 14, g.bottomY + Math.max(28, 34 * scale));
    this.drawCharacter(ctx, keeperX, keeperY, bowlKit, {
      role: "keeper",
      heightPx: 33 * scale,
      stridePhase: 0,
      bowlArmAngle: 0,
      facingDir: 1,
      armsRaised: this.celebrationKind === "wicket" && elapsedMs > 340,
      diving: isKeeperDive && elapsedMs > 255 && elapsedMs < 515,
      diveDir: 1,
    });

    if (ball) {
      this.drawBallJourney(
        ctx,
        g,
        ball,
        elapsedMs,
        now,
        { x: bowlerX + 4, y: bowlerY - 18 * scale },
        { x: g.cx + strikerOffsetX + 4, y: g.bottomY + 2 - 14 * scale },
        targetEnd,
        chaseIds[0] ?? null,
        keeperY,
      );
    }
    void w;
  }

  private drawSideOnBatsman(
    ctx: CanvasRenderingContext2D,
    x: number,
    footY: number,
    kit: TeamKit,
    h: number,
    ball: BallRecord | null,
    swingT: number,
    swingSide: number,
    stridePhase: number,
    shotAngle: number,
    elapsedMs: number,
  ): void {
    const headR = h * 0.145;
    const torsoH = h * 0.31;
    const legH = h * 0.34;
    const torsoW = h * 0.3;

    const lungeX =
      ball && ball.runs > 0 && !ball.isWicket
        ? swingSide * swingT * h * 0.12
        : ball?.isWicket
          ? -swingT * h * 0.1
          : 0;
    const torsoTilt =
      ball && ball.runs === 6
        ? swingSide * swingT * 0.28
        : ball && ball.runs >= 1 && !ball.isWicket
          ? swingSide * swingT * 0.2
          : ball?.isWicket
            ? -swingT * 0.24
            : 0.08 * swingT;

    const startBat = -0.95;
    let endBat = startBat;
    if (ball?.isWicket) {
      endBat = -1.35;
    } else if (ball?.runs === 6) {
      endBat = swingSide < 0 ? -2.35 : 1.95;
    } else if (ball?.runs === 4 || (ball && ball.runs >= 1)) {
      endBat = swingSide < 0 ? -2.05 : 1.55;
    } else if (ball) {
      endBat = 0.22;
    }
    const batAngle = lerp(startBat, endBat, swingT);

    ctx.save();
    ctx.translate(x + lungeX, footY);

    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.beginPath();
    ctx.ellipse(0, 1.5, h * 0.36, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    const stride = Math.sin(stridePhase) * h * 0.14;
    const hipY = -legH;
    const frontFootX =
      ball && ball.runs > 0 && !ball.isWicket ? swingSide * swingT * 5 : 0;

    ctx.strokeStyle = kit.pants;
    ctx.lineWidth = Math.max(3, h * 0.13);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.24, hipY);
    ctx.lineTo(-torsoW * 0.38 - stride * 0.5, -1);
    ctx.moveTo(torsoW * 0.24, hipY);
    ctx.lineTo(torsoW * 0.34 + frontFootX + stride * 0.5, -1);
    ctx.stroke();

    ctx.fillStyle = "#F1F5F9";
    ctx.fillRect(-torsoW * 0.52, hipY + legH * 0.2, torsoW * 0.3, legH * 0.62);
    ctx.fillRect(
      torsoW * 0.14 + frontFootX * 0.5,
      hipY + legH * 0.2,
      torsoW * 0.3,
      legH * 0.62,
    );

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(-torsoW * 0.38 - stride * 0.5, -1, 2, 0, Math.PI * 2);
    ctx.arc(torsoW * 0.34 + frontFootX + stride * 0.5, -1, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(torsoTilt);

    const shoulderY = -torsoH;
    const headY = shoulderY - headR * 0.9;

    ctx.fillStyle = kit.jersey;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.44, shoulderY);
    ctx.lineTo(torsoW * 0.5, shoulderY + 1);
    ctx.lineTo(torsoW * 0.34, 2);
    ctx.lineTo(-torsoW * 0.34, 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = kit.trim;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.42, shoulderY + 2);
    ctx.lineTo(torsoW * 0.48, shoulderY + 2.5);
    ctx.stroke();

    ctx.fillStyle = "#E8C39E";
    ctx.beginPath();
    ctx.arc(torsoW * 0.08, headY, headR * 0.92, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = kit.helmet;
    ctx.beginPath();
    ctx.arc(torsoW * 0.08, headY - headR * 0.14, headR * 1.1, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();

    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(torsoW * 0.08 - headR * 0.3, headY + headR * 0.2);
    ctx.lineTo(torsoW * 0.08 + headR * 0.85, headY + headR * 0.2);
    ctx.stroke();

    ctx.save();
    ctx.translate(torsoW * 0.2, shoulderY + torsoH * 0.48);
    ctx.rotate(batAngle);

    ctx.strokeStyle = kit.jersey;
    ctx.lineWidth = Math.max(2.4, h * 0.09);
    ctx.beginPath();
    ctx.moveTo(-3, -4);
    ctx.lineTo(0, h * 0.08);
    ctx.stroke();

    ctx.strokeStyle = "#4A2F1B";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, h * 0.22);
    ctx.stroke();

    ctx.fillStyle = "#E5C185";
    ctx.fillRect(-3.1, h * 0.2, 6.2, h * 0.48);
    ctx.strokeStyle = "#B48342";
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-3.1, h * 0.2, 6.2, h * 0.48);
    ctx.restore();

    ctx.restore();

    if (
      ball &&
      !ball.extraType &&
      !ball.isWicket &&
      elapsedMs >= 220 &&
      elapsedMs <= 460
    ) {
      const arcAlpha = 1 - (elapsedMs - 220) / 240;
      const baseAngle = shotAngle - Math.PI * 0.5;
      ctx.save();
      ctx.globalAlpha = clamp(arcAlpha, 0, 1);
      ctx.strokeStyle = ball.runs >= 4 ? "#FACC15" : "#F3F6FA";
      ctx.lineWidth = ball.runs >= 4 ? 3.8 : 2.6;
      ctx.beginPath();
      ctx.arc(0, hipY - torsoH * 0.35, h * 0.62, baseAngle - 0.85, baseAngle + 0.85);
      ctx.stroke();

      if (ball.runs >= 4 && elapsedMs >= 260 && elapsedMs <= 370) {
        ctx.fillStyle = "#FEF3C7";
        ctx.beginPath();
        ctx.arc(swingSide * 6, hipY - 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawCharacter(
    ctx: CanvasRenderingContext2D,
    x: number,
    footY: number,
    kit: TeamKit,
    pose: CharacterPose,
  ): void {
    const h = pose.heightPx;
    const headR = h * 0.15;
    const torsoH = h * 0.32;
    const legH = h * 0.34;
    const torsoW = h * 0.32;

    ctx.save();
    ctx.translate(x, footY);

    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.beginPath();
    ctx.ellipse(0, 1.5, h * 0.33, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pose.diving) {
      ctx.translate(0, -h * 0.25);
      ctx.rotate(pose.diveDir * 1.18);
    }

    const crouch = pose.role === "keeper" ? h * 0.1 : 0;
    const stride = Math.sin(pose.stridePhase) * h * 0.16;
    const hipY = -legH + crouch;
    const shoulderY = hipY - torsoH;
    const headY = shoulderY - headR * 0.92;

    ctx.strokeStyle = kit.pants;
    ctx.lineWidth = Math.max(2.8, h * 0.13);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.26, hipY);
    ctx.lineTo(-torsoW * 0.32 - stride * 0.65, -1);
    ctx.moveTo(torsoW * 0.26, hipY);
    ctx.lineTo(torsoW * 0.32 + stride * 0.65, -1);
    ctx.stroke();

    if (pose.role === "nonStriker" || pose.role === "keeper") {
      ctx.fillStyle = "#F1F5F9";
      ctx.fillRect(-torsoW * 0.44, hipY + legH * 0.22, torsoW * 0.28, legH * 0.56);
      ctx.fillRect(torsoW * 0.16, hipY + legH * 0.22, torsoW * 0.28, legH * 0.56);
    }

    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath();
    ctx.arc(-torsoW * 0.32 - stride * 0.65, -1, 1.9, 0, Math.PI * 2);
    ctx.arc(torsoW * 0.32 + stride * 0.65, -1, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = kit.jersey;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.54, shoulderY + 1);
    ctx.lineTo(torsoW * 0.54, shoulderY + 1);
    ctx.lineTo(torsoW * 0.38, hipY + 2);
    ctx.lineTo(-torsoW * 0.38, hipY + 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = kit.trim;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.52, shoulderY + 2);
    ctx.lineTo(torsoW * 0.52, shoulderY + 2);
    ctx.stroke();

    if (pose.armsRaised) {
      ctx.strokeStyle = kit.jersey;
      ctx.lineWidth = Math.max(2.2, h * 0.1);
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.46, shoulderY + 2);
      ctx.lineTo(-torsoW * 0.85, headY - 6);
      ctx.moveTo(torsoW * 0.46, shoulderY + 2);
      ctx.lineTo(torsoW * 0.85, headY - 6);
      ctx.stroke();
    } else if (pose.role === "bowler") {
      ctx.save();
      ctx.translate(torsoW * 0.46, shoulderY + 2);
      ctx.rotate(pose.bowlArmAngle);
      ctx.strokeStyle = kit.jersey;
      ctx.lineWidth = Math.max(2.2, h * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -h * 0.32);
      ctx.stroke();
      ctx.restore();
    } else if (pose.role === "keeper") {
      ctx.strokeStyle = kit.jersey;
      ctx.lineWidth = Math.max(2.2, h * 0.1);
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.48, shoulderY + 3);
      ctx.lineTo(-torsoW * 0.9, hipY + 1);
      ctx.moveTo(torsoW * 0.48, shoulderY + 3);
      ctx.lineTo(torsoW * 0.9, hipY + 1);
      ctx.stroke();
      ctx.fillStyle = "#F4F4F6";
      ctx.beginPath();
      ctx.arc(-torsoW * 0.92, hipY + 1, 2.9, 0, Math.PI * 2);
      ctx.arc(torsoW * 0.92, hipY + 1, 2.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose.role === "nonStriker") {
      ctx.save();
      ctx.translate(torsoW * 0.22 * pose.facingDir, hipY - torsoH * 0.15);
      ctx.rotate(0.4);
      ctx.strokeStyle = "#5C3D24";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, h * 0.2);
      ctx.stroke();
      ctx.fillStyle = "#E5C185";
      ctx.fillRect(-2.3, h * 0.18, 4.6, h * 0.4);
      ctx.restore();
    } else {
      const armSwing = Math.sin(pose.stridePhase) * h * 0.14;
      ctx.strokeStyle = kit.jersey;
      ctx.lineWidth = Math.max(2, h * 0.095);
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.45, shoulderY + 3);
      ctx.lineTo(-torsoW * 0.72, hipY - armSwing);
      ctx.moveTo(torsoW * 0.45, shoulderY + 3);
      ctx.lineTo(torsoW * 0.72, hipY + armSwing);
      ctx.stroke();
    }

    ctx.fillStyle = "#E8C39E";
    ctx.beginPath();
    ctx.arc(0, headY, headR * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = kit.helmet;
    ctx.beginPath();
    ctx.arc(0, headY - headR * 0.14, headR * 1.08, Math.PI, Math.PI * 2);
    ctx.fill();

    if (pose.role === "nonStriker" || pose.role === "keeper") {
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-headR * 0.75, headY + headR * 0.25);
      ctx.lineTo(headR * 0.75, headY + headR * 0.25);
      ctx.stroke();
    }

    ctx.restore();
  }

  private computeBallTargetPoint(
    g: StadiumGeometry,
    ball: BallRecord,
    shotAngle: number,
  ): Point2D {
    if (ball.runs === 6) {
      return {
        x: g.cx + Math.sin(shotAngle) * g.ovalRx * 1.12,
        y: g.cy - Math.cos(shotAngle) * g.ovalRy * 1.08,
      };
    }
    if (ball.runs === 4) {
      return {
        x: g.cx + Math.sin(shotAngle) * g.ovalRx * 0.99,
        y: g.cy - Math.cos(shotAngle) * g.ovalRy * 0.98,
      };
    }
    if (ball.runs >= 1 && ball.runs <= 3) {
      const rScale = 0.56 + ball.runs * 0.08;
      return {
        x: g.cx + Math.sin(shotAngle) * g.ovalRx * rScale,
        y: g.cy - Math.cos(shotAngle) * g.ovalRy * rScale,
      };
    }
    if (ball.extraType === "WD") {
      return { x: g.cx + g.bottomHalfW * 1.4, y: g.bottomY + 12 };
    }
    return { x: g.cx + 8, y: g.bottomY - 6 };
  }

  private pickChasingFielders(
    g: StadiumGeometry,
    target: Point2D,
    count: number,
  ): number[] {
    const scored = FIELDER_SLOTS.map((slot) => {
      const fx = g.cx + Math.sin(slot.normAngle) * g.ovalRx * slot.normRadius;
      const fy = g.cy - Math.cos(slot.normAngle) * g.ovalRy * slot.normRadius;
      return { id: slot.id, dist: Math.hypot(fx - target.x, fy - target.y) };
    });
    scored.sort((a, b) => a.dist - b.dist);
    return scored.slice(0, count).map((entry) => entry.id);
  }

  private drawStumpsWireframe(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    heightPx: number,
    broken: boolean,
  ): void {
    if (broken && this.brokenStumps.length > 0) {
      for (const s of this.brokenStumps) {
        ctx.save();
        ctx.translate(cx + s.x, baseY + s.y);
        ctx.rotate(s.angle);
        ctx.strokeStyle = s.isBail ? "#FDA4AF" : "#D91636";
        ctx.lineWidth = s.isBail ? 2.2 : 1.7;
        ctx.beginPath();
        if (s.isBail) {
          ctx.moveTo(-s.height * 0.5, 0);
          ctx.lineTo(s.height * 0.5, 0);
        } else {
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -s.height);
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    const offsets = [-4.5, 0, 4.5];
    ctx.strokeStyle = "rgba(243,246,250,0.88)";
    ctx.lineWidth = 1.4;
    for (const ox of offsets) {
      ctx.beginPath();
      ctx.moveTo(cx + ox, baseY);
      ctx.lineTo(cx + ox, baseY - heightPx);
      ctx.stroke();
    }
    ctx.strokeStyle = "#F5B700";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(cx - 5.5, baseY - heightPx);
    ctx.lineTo(cx + 5.5, baseY - heightPx);
    ctx.stroke();
  }

  private drawBallJourney(
    ctx: CanvasRenderingContext2D,
    g: StadiumGeometry,
    ball: BallRecord,
    elapsedMs: number,
    now: number,
    release: Point2D,
    batContact: Point2D,
    targetEnd: Point2D,
    leadFielderId: number | null,
    keeperY: number,
  ): void {
    const zone = deriveLengthZone(ball);
    const bounceY = lerp(g.topY, g.bottomY, zone.ratio);
    const seamOffset =
      ball.extraType === "WD"
        ? g.bottomHalfW * 1.15
        : ball.extraType === "NB"
          ? -g.bottomHalfW * 0.55
          : ((ball.seq % 5) - 2) * 5;
    const bounceX = g.cx + seamOffset * 0.4;
    const impactX = ball.isWicket ? g.cx : batContact.x;
    const impactY = ball.isWicket ? g.bottomY - 6 : batContact.y;

    const pitchT = clamp((elapsedMs - RELEASE_MS) / (BOUNCE_MS - RELEASE_MS), 0, 1);
    const seamT = clamp((elapsedMs - BOUNCE_MS) / (CONTACT_MS - BOUNCE_MS), 0, 1);
    const shotT = clamp((elapsedMs - CONTACT_MS) / (SHOT_END_MS - CONTACT_MS), 0, 1);

    const traceColor = ball.isWicket
      ? "#D91636"
      : ball.runs === 6
        ? "#F5B700"
        : ball.runs === 4
          ? "#22D3EE"
          : ball.runs > 0
            ? "#F5B700"
            : "#F4F5F7";

    if (pitchT > 0) {
      const px = lerp(release.x, bounceX, pitchT);
      const py = lerp(release.y, bounceY, pitchT) - Math.sin(pitchT * Math.PI) * 14;
      ctx.strokeStyle = "rgba(255,255,255,0.88)";
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(release.x, release.y);
      ctx.quadraticCurveTo(
        (release.x + bounceX) * 0.5,
        (release.y + bounceY) * 0.5 - 14,
        px,
        py,
      );
      ctx.stroke();

      if (pitchT < 1) {
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (pitchT >= 1) {
      const pulse = 4 + ((now * 0.02) % 9);
      ctx.strokeStyle = ball.isWicket
        ? "rgba(240,91,102,0.88)"
        : ball.runs === 4
          ? "rgba(125,211,252,0.85)"
          : "rgba(199,243,107,0.84)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(bounceX, bounceY, pulse, pulse * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = traceColor;
      ctx.beginPath();
      ctx.ellipse(bounceX, bounceY, 3, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (seamT > 0) {
      const sx = lerp(bounceX, impactX, seamT);
      const sy = lerp(bounceY, impactY, seamT);
      ctx.strokeStyle = traceColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bounceX, bounceY);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }

    if (shotT > 0 && (ball.runs > 0 || ball.extraType === "WD")) {
      const ease = easeOutCubic(shotT);
      const isSix = ball.runs === 6;
      const groundX = lerp(impactX, targetEnd.x, ease);
      const groundY = lerp(impactY, targetEnd.y, ease);
      const arcLift = isSix ? Math.sin(ease * Math.PI) * 80 : 0;
      const ballY = groundY - arcLift;

      if (isSix) {
        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.beginPath();
        ctx.ellipse(
          groundX,
          groundY,
          3.4 + Math.sin(ease * Math.PI) * 3.2,
          1.7 + Math.sin(ease * Math.PI) * 1.2,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      ctx.strokeStyle = traceColor;
      ctx.lineWidth = ball.runs >= 4 ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.moveTo(impactX, impactY);
      if (isSix) {
        const segments = 16;
        for (let i = 1; i <= segments; i += 1) {
          const s = (ease * i) / segments;
          const sx = lerp(impactX, targetEnd.x, s);
          const sy = lerp(impactY, targetEnd.y, s) - Math.sin(s * Math.PI) * 80;
          ctx.lineTo(sx, sy);
        }
      } else {
        ctx.lineTo(groundX, ballY);
      }
      ctx.stroke();

      ctx.fillStyle = ball.runs === 6 ? "#FDE047" : ball.runs === 4 ? "#7DD3FC" : traceColor;
      ctx.beginPath();
      ctx.arc(
        groundX,
        ballY,
        isSix ? 3.5 + Math.sin(ease * Math.PI) * 2.2 : 3.5,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      if (
        ball.runs >= 1 &&
        ball.runs <= 3 &&
        elapsedMs > SHOT_END_MS &&
        leadFielderId !== null
      ) {
        const retT = easeOutCubic(clamp((elapsedMs - SHOT_END_MS) / 380, 0, 1));
        const rx = lerp(targetEnd.x, g.cx, retT);
        const ry = lerp(targetEnd.y, keeperY - 12, retT);
        ctx.strokeStyle = "rgba(199,243,107,0.78)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(targetEnd.x, targetEnd.y);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

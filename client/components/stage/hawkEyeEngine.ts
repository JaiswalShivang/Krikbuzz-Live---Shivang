import type { BallRecord } from "@/types/krikbuzz";

export interface KineticTakeover {
  readonly id: number;
  readonly kind: "FOUR" | "SIX" | "WICKET" | "OVER";
  readonly headline: string;
  readonly subline: string;
  readonly metric?: string;
}

export interface HawkEyeCallbacks {
  readonly onTakeover?: (takeover: KineticTakeover | null) => void;
  readonly onTelemetryLabel?: (label: string | null) => void;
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

interface TeamKit {
  readonly jersey: string;
  readonly trim: string;
  readonly collar: string;
  readonly pants: string;
  readonly helmet: string;
  readonly flag: string;
}

interface CharacterPose {
  readonly role: "bowler" | "striker" | "nonStriker" | "keeper" | "fielder";
  readonly heightPx: number;
  readonly stridePhase: number;
  readonly batAngle: number;
  readonly bowlArmAngle: number;
  readonly facingDir: number;
  readonly armsRaised: boolean;
  readonly diving: boolean;
  readonly diveDir: number;
  readonly recoil: number;
}

const DURATION_MS = 2400;
const TAKEOVER_HOLD_MS = 1600;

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
    const theta = lerp(-Math.PI * 0.98, -Math.PI * 0.02, u) + (seededRand(i * 9.3) - 0.5) * 0.04;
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
  private readonly callbacks: HawkEyeCallbacks;
  private readonly observer: ResizeObserver;
  private readonly spectators: readonly Spectator[];
  private readonly flags: readonly StadiumFlag[];

  private width = 640;
  private height = 345;
  private dpr = 1;
  private rafId: number | null = null;
  private destroyed = false;
  private reducedMotion = false;

  private battingTeam = "IND";
  private bowlingTeam = "AUS";
  private lastProcessedSeq = 0;

  private activeBall: BallRecord | null = null;
  private animStartMs = 0;
  private lastFrameMs = 0;
  private takeoverTriggeredForSeq = 0;
  private impactTriggeredForSeq = 0;
  private takeoverTimer: ReturnType<typeof setTimeout> | null = null;
  private takeoverId = 0;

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
    this.particles = [];
    this.brokenStumps = [];
    this.celebrationKind = "none";
    this.takeoverTriggeredForSeq = 0;
    this.impactTriggeredForSeq = 0;
    this.clearTakeover();
    this.callbacks.onTelemetryLabel?.(null);
  }

  setMatchContext(
    battingTeam: string,
    bowlingTeam: string,
    balls: readonly BallRecord[],
  ): void {
    this.battingTeam = battingTeam;
    this.bowlingTeam = bowlingTeam;
    void balls;
  }

  enqueueBall(ball: BallRecord, skipAnimation = false): void {
    if (ball.seq <= this.lastProcessedSeq) {
      return;
    }
    this.lastProcessedSeq = ball.seq;
    this.activeBall = ball;
    this.animStartMs = performance.now();
    this.particles = [];
    this.brokenStumps = [];
    this.celebrationKind = "none";
    this.takeoverTriggeredForSeq = skipAnimation ? ball.seq : 0;
    this.impactTriggeredForSeq = skipAnimation ? ball.seq : 0;

    const zone = deriveLengthZone(ball);
    const speedKph = 132 + ((ball.seq * 7) % 16);
    this.callbacks.onTelemetryLabel?.(
      `${speedKph} KM/H · ${zone.label} · ${getLastName(ball.bowler)}`,
    );

    if (skipAnimation) {
      this.clearTakeover();
    } else if (this.reducedMotion) {
      this.triggerImpactAndTakeover(ball, this.animStartMs);
    }

    this.drawFrame(performance.now());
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
    this.callbacks.onTakeover?.(null);
  }

  private getStadiumGeometry(): {
    readonly cx: number;
    readonly cy: number;
    readonly ovalRx: number;
    readonly ovalRy: number;
    readonly topY: number;
    readonly bottomY: number;
    readonly topHalfW: number;
    readonly bottomHalfW: number;
  } {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.635;
    const ovalRx = w * 0.495;
    const ovalRy = h * 0.415;
    const topY = cy - ovalRy * 0.36;
    const bottomY = cy + ovalRy * 0.34;
    const topHalfW = Math.max(22, w * 0.036);
    const bottomHalfW = Math.max(36, w * 0.068);
    return { cx, cy, ovalRx, ovalRy, topY, bottomY, topHalfW, bottomHalfW };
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
      for (let i = 0; i < 24; i += 1) {
        const a = seededRand(ball.seq + i * 2.7) * Math.PI * 2;
        const sp = 30 + seededRand(ball.seq + i * 4.3) * 88;
        this.particles.push({
          x: ix,
          y: iy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 24,
          life: 0,
          maxLife: 0.6 + seededRand(i * 1.9) * 0.45,
          size: 1.8 + seededRand(i * 3.1) * 2,
          color: i % 3 === 0 ? "#FEF3C7" : "#F5B800",
          gravity: 110,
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
        for (let i = 0; i < 12; i += 1) {
          const spread = (seededRand(ball.seq + pa * 10 + i) - 0.5) * 44;
          const lift = 68 + seededRand(i * 5.7 + pa * 13) * 115;
          this.particles.push({
            x: px,
            y: py,
            vx: spread,
            vy: -lift,
            life: 0,
            maxLife: 0.9 + seededRand(i * 2.3) * 0.65,
            size: 1.8 + seededRand(i * 4.1) * 2.4,
            color: i % 4 === 0 ? "#FFFFFF" : i % 2 === 0 ? "#FBBF24" : "#F59E0B",
            gravity: 115,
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
          { x: -6, y: 0, vx: -58, vy: -95, angle: 0, vAngle: -8.5, height: 18, isBail: false },
          { x: 0, y: 0, vx: 12, vy: -125, angle: 0, vAngle: 11.2, height: 18, isBail: false },
          { x: 6, y: 0, vx: 64, vy: -82, angle: 0, vAngle: 7.8, height: 18, isBail: false },
          { x: -3, y: -18, vx: -95, vy: -145, angle: 0, vAngle: -16, height: 7, isBail: true },
          { x: 3, y: -18, vx: 98, vy: -152, angle: 0, vAngle: 17, height: 7, isBail: true },
        ];
      }

      for (let i = 0; i < 24; i += 1) {
        const a = seededRand(ball.seq + i * 3.3) * Math.PI * 2;
        const sp = 36 + seededRand(ball.seq + i * 6.1) * 98;
        this.particles.push({
          x: sx,
          y: sy - 10,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 38,
          life: 0,
          maxLife: 0.6 + seededRand(i * 2.9) * 0.45,
          size: 1.8 + seededRand(i * 3.7) * 2,
          color: i % 3 === 0 ? "#FCA5A5" : "#E11D48",
          gravity: 130,
        });
      }
      return;
    }

    if (ball.runs >= 1 && ball.runs <= 3) {
      this.celebrationKind = "clap";
      this.celebrationStartMs = now;
    }
  }

  private triggerImpactAndTakeover(ball: BallRecord, now: number): void {
    this.spawnImpactEffects(ball, now);
    if (this.takeoverTriggeredForSeq === ball.seq) {
      return;
    }
    this.takeoverTriggeredForSeq = ball.seq;

    let takeover: KineticTakeover | null = null;
    this.takeoverId += 1;
    const id = this.takeoverId;

    if (ball.isWicket) {
      const modeLabel = (ball.wicketType ?? "OUT").toUpperCase();
      takeover = {
        id,
        kind: "WICKET",
        headline: "WICKET!",
        subline: `${ball.batter.toUpperCase()} · ${modeLabel} b ${ball.bowler.toUpperCase()}`,
        metric: "OUT",
      };
    } else if (ball.runs === 6) {
      const meters = deriveSixMeters(ball);
      takeover = {
        id,
        kind: "SIX",
        headline: "MAXIMUM · SIX",
        subline: ball.commentary ?? `${ball.batter.toUpperCase()} CLEARS THE ROPE`,
        metric: `${meters} METRES`,
      };
    } else if (ball.runs === 4) {
      takeover = {
        id,
        kind: "FOUR",
        headline: "FOUR · BOUNDARY",
        subline: ball.commentary ?? `${ball.batter.toUpperCase()} FINDS THE ROPE`,
        metric: "FOUR",
      };
    } else if (ball.isLegal && ball.ballInOver === 6) {
      takeover = {
        id,
        kind: "OVER",
        headline: `OVER ${ball.over + 1} COMPLETE`,
        subline: `${this.battingTeam} VS ${this.bowlingTeam}`,
      };
    }

    if (!takeover) {
      return;
    }

    if (this.takeoverTimer) {
      clearTimeout(this.takeoverTimer);
    }
    this.callbacks.onTakeover?.(takeover);
    this.takeoverTimer = setTimeout(() => {
      this.callbacks.onTakeover?.(null);
      this.takeoverTimer = null;
    }, TAKEOVER_HOLD_MS);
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
      if (this.activeBall.isWicket && elapsed >= 560) {
        this.triggerImpactAndTakeover(this.activeBall, now);
      } else if (this.activeBall.runs === 4 && elapsed >= 1020) {
        this.triggerImpactAndTakeover(this.activeBall, now);
      } else if (this.activeBall.runs === 6 && elapsed >= 1120) {
        this.triggerImpactAndTakeover(this.activeBall, now);
      } else if (this.activeBall.runs >= 1 && this.activeBall.runs <= 3 && elapsed >= 760) {
        this.spawnImpactEffects(this.activeBall, now);
      } else if (
        this.activeBall.isLegal &&
        this.activeBall.ballInOver === 6 &&
        !this.activeBall.isWicket &&
        this.activeBall.runs < 4 &&
        elapsed >= 1500
      ) {
        this.triggerImpactAndTakeover(this.activeBall, now);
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
      now - this.celebrationStartMs > 2400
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
  }

  private drawFrame(now: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    const progress =
      this.reducedMotion || !this.activeBall
        ? 1
        : clamp((now - this.animStartMs) / DURATION_MS, 0, 1);

    this.drawPitchMode(ctx, w, h, progress, now);

    ctx.restore();
  }

  private drawPackedStadiumBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    now: number,
  ): ReturnType<HawkEyeEngine["getStadiumGeometry"]> {
    const g = this.getStadiumGeometry();
    const tSec = now * 0.001;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#05080F");
    sky.addColorStop(0.42, "#0B1320");
    sky.addColorStop(1, "#05080D");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const tierColors = ["#0E1624", "#0C1320", "#0A101A"];
    const fasciaColor =
      this.celebrationKind === "wicket"
        ? Math.sin(tSec * 20) > 0
          ? "#E11D48"
          : "#FB7185"
        : this.celebrationKind === "six"
          ? Math.sin(tSec * 18) > 0
            ? "#FBBF24"
            : "#F59E0B"
          : this.celebrationKind === "four"
            ? "#F5B800"
            : "rgba(56,189,248,0.28)";

    for (let t = 2; t >= 0; t -= 1) {
      const rx = g.ovalRx * (1.09 + t * 0.09);
      const ry = g.ovalRy * (1.12 + t * 0.13);
      ctx.beginPath();
      ctx.ellipse(g.cx, g.cy, rx, ry, 0, Math.PI * 0.96, Math.PI * 2.04);
      ctx.fillStyle = tierColors[t]!;
      ctx.fill();
      ctx.strokeStyle = t < 2 ? fasciaColor : "rgba(255,255,255,0.08)";
      ctx.lineWidth = t < 2 ? 1.8 : 1;
      ctx.stroke();
    }

    const beamBoost =
      this.celebrationKind === "six"
        ? 0.2
        : this.celebrationKind === "four"
          ? 0.12
          : 0.075;
    const beamColor =
      this.celebrationKind === "six"
        ? `rgba(251,191,36,${beamBoost + 0.08})`
        : this.celebrationKind === "wicket"
          ? `rgba(225,29,72,${beamBoost + 0.04})`
          : `rgba(226,238,255,${beamBoost})`;

    const towers: readonly Point2D[] = [
      { x: w * 0.07, y: 8 },
      { x: w * 0.28, y: 4 },
      { x: w * 0.72, y: 4 },
      { x: w * 0.93, y: 8 },
    ];
    for (const tw of towers) {
      const grad = ctx.createRadialGradient(tw.x, tw.y, 4, tw.x, tw.y, h * 0.98);
      grad.addColorStop(0, beamColor);
      grad.addColorStop(1, "rgba(5,8,13,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tw.x - 14, tw.y);
      ctx.lineTo(tw.x + 14, tw.y);
      ctx.lineTo(g.cx + (g.cx - tw.x) * 0.24 + w * 0.17, g.cy + g.ovalRy * 0.35);
      ctx.lineTo(g.cx + (g.cx - tw.x) * 0.24 - w * 0.17, g.cy + g.ovalRy * 0.35);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle =
        this.celebrationKind === "six" ? "#FEF3C7" : "rgba(248,250,252,0.9)";
      ctx.beginPath();
      ctx.arc(tw.x, tw.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawAudience(ctx, g.cx, g.cy, g.ovalRx, g.ovalRy, now);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, g.ovalRx, g.ovalRy, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = "#081E14";
    ctx.fillRect(0, 0, w, h);

    const stripeCount = 14;
    const stripeH = (g.ovalRy * 2) / stripeCount;
    for (let i = 0; i < stripeCount; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = "#0C2A1C";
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

    if (this.celebrationKind === "wicket") {
      const spot = ctx.createRadialGradient(
        g.cx,
        g.cy + 4,
        Math.min(w, h) * 0.14,
        g.cx,
        g.cy + 4,
        g.ovalRx * 0.95,
      );
      spot.addColorStop(0, "rgba(0,0,0,0)");
      spot.addColorStop(1, "rgba(4,6,10,0.62)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();

    this.drawLedPerimeter(ctx, g.cx, g.cy, g.ovalRx, g.ovalRy, now);

    return g;
  }

  private drawAudience(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    ovalRx: number,
    ovalRy: number,
    now: number,
  ): void {
    const batKit = getTeamKit(this.battingTeam);
    const bowlKit = getTeamKit(this.bowlingTeam);
    const tSec = now * 0.001;
    const celebElapsed = (now - this.celebrationStartMs) * 0.001;

    for (const s of this.spectators) {
      let jumpY = Math.sin(tSec * 2 + s.phase) * 0.7;
      let armsUp = false;

      if (this.celebrationKind === "four") {
        const w1 = this.celebrationAngleRad + (celebElapsed - 0.08) * 2.9;
        const w2 = this.celebrationAngleRad - (celebElapsed - 0.08) * 2.9;
        const d = Math.min(angleDiff(s.theta, w1), angleDiff(s.theta, w2));
        if (d < 0.6) {
          const factor = 1 - d / 0.6;
          jumpY = -factor * 8.2;
          armsUp = factor > 0.25;
        }
      } else if (this.celebrationKind === "six") {
        jumpY = -Math.abs(Math.sin(tSec * s.freq + s.phase)) * 8.5;
        armsUp = true;
      } else if (this.celebrationKind === "wicket") {
        if (s.team === "bowling") {
          jumpY = -Math.abs(Math.sin(tSec * s.freq + s.phase)) * 7.8;
          armsUp = true;
        }
      } else if (this.celebrationKind === "clap") {
        jumpY = -Math.abs(Math.sin(tSec * 6 + s.phase)) * 2;
      }

      const x = cx + s.normX * ovalRx;
      const y = cy + s.normY * ovalRy + s.heightOffset + jumpY;

      const color =
        s.team === "batting"
          ? batKit.flag
          : s.team === "bowling"
            ? bowlKit.flag
            : s.team === "white"
              ? "#E2E8F0"
              : "#475569";

      ctx.globalAlpha = armsUp ? 0.96 : 0.62 + s.tier * 0.1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, s.headR, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(x, y + s.headR * 1.15, s.shoulderW * 0.52, s.headR * 0.72, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      if (armsUp) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - s.shoulderW * 0.42, y + 1);
        ctx.lineTo(x - s.shoulderW * 0.68, y - s.headR * 2.2);
        ctx.moveTo(x + s.shoulderW * 0.42, y + 1);
        ctx.lineTo(x + s.shoulderW * 0.68, y - s.headR * 2.2);
        ctx.stroke();
      }

      const flashCycle = (tSec * 0.7 + s.flashOffset) % 14;
      if (flashCycle < 0.12 || (this.celebrationKind === "six" && flashCycle < 0.35)) {
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(x, y - 1.5, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const flag of this.flags) {
      const fx = cx + flag.normX * ovalRx;
      const fy = cy + flag.normY * ovalRy;
      const speed =
        this.celebrationKind === "six" || this.celebrationKind === "four"
          ? 14
          : this.celebrationKind === "wicket"
            ? 12
            : 4.5;
      const sway = Math.sin(tSec * speed + flag.phase) * 0.42;
      const poleH = flag.size * 1.9;
      const color = flag.team === "batting" ? batKit.flag : bowlKit.flag;

      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.translate(fx, fy);
      ctx.rotate(sway);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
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

    ctx.globalAlpha = 1;
  }

  private drawLedPerimeter(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    ovalRx: number,
    ovalRy: number,
    now: number,
  ): void {
    const t = now * 0.001;
    let ringColor = "rgba(0,229,153,0.36)";
    let lineWidth = 2.2;

    if (this.celebrationKind === "four") {
      ringColor = "#F5B800";
      lineWidth = 3.2;
    } else if (this.celebrationKind === "six") {
      ringColor = Math.sin(t * 18) > 0 ? "#FBBF24" : "#F59E0B";
      lineWidth = 3.8;
    } else if (this.celebrationKind === "wicket") {
      ringColor = Math.sin(t * 20) > 0 ? "#E11D48" : "#FF3B4E";
      lineWidth = 3.8;
    }

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.ellipse(cx, cy, ovalRx, ovalRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (this.celebrationKind === "four") {
      const elapsed = now - this.celebrationStartMs;
      const arcSpan = clamp(elapsed / 900, 0, 1) * Math.PI * 0.9;
      ctx.strokeStyle = "#FEF3C7";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        ovalRx,
        ovalRy,
        0,
        this.celebrationAngleRad - arcSpan,
        this.celebrationAngleRad + arcSpan,
      );
      ctx.stroke();
    } else if (this.celebrationKind === "none") {
      const sweep = (t * 0.65) % (Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, ovalRx, ovalRy, 0, sweep, sweep + 0.35);
      ctx.stroke();
    }
  }

  private drawPitchMode(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    progress: number,
    now: number,
  ): void {
    const g = this.drawPackedStadiumBackdrop(ctx, w, h, now);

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
      { label: "GOOD", start: 0.42, end: 0.66, fill: "rgba(0,229,153,0.12)" },
      { label: "FULL", start: 0.66, end: 0.82, fill: "rgba(245,184,0,0.14)" },
      { label: "YORKER", start: 0.82, end: 0.94, fill: "rgba(225,29,72,0.18)" },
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

      ctx.fillStyle = "rgba(243,246,250,0.68)";
      ctx.font = "700 8px monospace";
      ctx.textAlign = "right";
      ctx.fillText(z.label, g.cx - hw2 - 14, (y1 + y2) * 0.5 + 3);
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

    const ball = this.activeBall;
    const isBroken = this.brokenStumps.length > 0;
    this.drawStumpsWireframe(ctx, g.cx, g.topY + 2, 11, false);

    const batKit = getTeamKit(this.battingTeam);
    const bowlKit = getTeamKit(this.bowlingTeam);
    const scale = clamp(h / 345, 0.72, 1.05);

    const runUpT = ball ? easeInOutQuad(clamp(progress / 0.24, 0, 1)) : 0;
    const shotAngle = ball ? deriveShotAngle(ball) : 0;
    const hasShot = Boolean(ball && !ball.isWicket && ball.runs > 0);
    const isRunSwap = Boolean(ball && !ball.isWicket && ball.runs >= 1 && ball.runs <= 3);
    const swapT = isRunSwap ? easeInOutQuad(clamp((progress - 0.34) / 0.52, 0, 1)) : 0;

    const targetEnd = ball
      ? this.computeBallTargetPoint(g, ball, shotAngle)
      : { x: g.cx, y: g.bottomY };

    const chaseIds =
      ball && hasShot ? this.pickChasingFielders(g, targetEnd, ball.runs >= 4 ? 2 : 1) : [];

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
        const sprintT = easeOutCubic(clamp((progress - 0.28) / 0.32, 0, 1));
        const interceptRatio =
          ball.runs === 6 ? 0.94 : ball.runs === 4 ? 0.88 : 0.82;
        const ix = lerp(g.cx, targetEnd.x, interceptRatio);
        const iy = lerp(g.bottomY - 8, targetEnd.y, interceptRatio);
        const pull = isLead ? 0.9 : 0.48;
        fx = lerp(baseX, ix, sprintT * pull);
        fy = lerp(baseY, iy, sprintT * pull);
        sprinting = progress > 0.28 && progress < 0.68;
        if (ball.runs === 4 && isLead && progress > 0.44 && progress < 0.74) {
          diving = true;
          diveDir = fx >= baseX ? 1 : -1;
        }
      }

      const depthRatio = clamp((fy - g.topY) / Math.max(1, h - g.topY), 0, 1);
      const fielderH = (22 + depthRatio * 6) * scale;

      this.drawCharacter(ctx, fx, fy, bowlKit, {
        role: "fielder",
        heightPx: fielderH,
        stridePhase: sprinting ? progress * 28 : 0,
        batAngle: 0,
        bowlArmAngle: 0,
        facingDir: fx <= g.cx ? 1 : -1,
        armsRaised: this.celebrationKind === "wicket" && progress > 0.38,
        diving,
        diveDir,
        recoil: 0,
      });
    }

    const bowlerX = g.cx - g.topHalfW * 0.52;
    const bowlerY = lerp(g.topY - 14, g.topY + 8, runUpT);
    const bowlArmAngle =
      ball && progress < 0.26
        ? lerp(-2.4, 1.1, clamp(progress / 0.22, 0, 1))
        : -0.25;
    this.drawCharacter(ctx, bowlerX, bowlerY, bowlKit, {
      role: "bowler",
      heightPx: 30 * scale,
      stridePhase: ball && progress < 0.24 ? progress * 34 : 0,
      batAngle: 0,
      bowlArmAngle,
      facingDir: 1,
      armsRaised: this.celebrationKind === "wicket" && progress > 0.32,
      diving: false,
      diveDir: 1,
      recoil: 0,
    });

    const nonStrikerX = g.cx + g.topHalfW * 1.05;
    const nonStrikerY = lerp(g.topY + 12, g.bottomY - 16, swapT);
    this.drawCharacter(ctx, nonStrikerX, nonStrikerY, batKit, {
      role: "nonStriker",
      heightPx: 29 * scale,
      stridePhase: isRunSwap && progress > 0.34 && progress < 0.86 ? progress * 24 : 0,
      batAngle: 0.42,
      bowlArmAngle: 0,
      facingDir: -1,
      armsRaised: false,
      diving: false,
      diveDir: 1,
      recoil: 0,
    });

    this.drawStumpsWireframe(ctx, g.cx, g.bottomY + 2, 18, isBroken);

    const strikerX = lerp(g.cx - 10, g.cx + 10, swapT);
    const strikerY = lerp(g.bottomY - 2, g.topY + 18, swapT);
    let batAngle = -0.38;
    let recoil = 0;
    if (ball && progress >= 0.2 && progress <= 0.46) {
      const swingT = easeOutCubic(clamp((progress - 0.2) / 0.16, 0, 1));
      if (ball.runs === 6) {
        batAngle = lerp(-1.25, 1.45, swingT);
      } else if (ball.runs === 4 || ball.runs >= 1) {
        batAngle = lerp(-0.92, 1.05, swingT);
      } else if (ball.isWicket) {
        batAngle = lerp(-0.4, -1.2, swingT);
        recoil = swingT * 3;
      } else {
        batAngle = lerp(-0.38, 0.28, swingT);
      }
    }
    this.drawCharacter(ctx, strikerX, strikerY, batKit, {
      role: "striker",
      heightPx: 38 * scale,
      stridePhase: isRunSwap && progress > 0.34 && progress < 0.86 ? progress * 24 + 1.5 : 0,
      batAngle,
      bowlArmAngle: 0,
      facingDir: 1,
      armsRaised: false,
      diving: false,
      diveDir: 1,
      recoil,
    });

    if (ball && progress >= 0.22 && progress <= 0.4 && !ball.extraType && ball.runs > 0) {
      const swingT = easeOutCubic(clamp((progress - 0.22) / 0.14, 0, 1));
      const arcStart = shotAngle - 1.25;
      const arcEnd = lerp(arcStart, shotAngle + 0.72, swingT);
      ctx.strokeStyle =
        ball.runs >= 4 ? "rgba(250,204,21,0.9)" : "rgba(243,246,250,0.72)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(strikerX, strikerY - 14 * scale, 22 * scale, arcStart - Math.PI / 2, arcEnd - Math.PI / 2);
      ctx.stroke();
    }

    const isKeeperDive = Boolean(
      ball?.isWicket && (ball.wicketType === "caught" || ball.wicketType === "caught behind"),
    );
    const keeperX =
      g.cx +
      (isKeeperDive
        ? Math.sin(clamp((progress - 0.26) / 0.18, 0, 1) * Math.PI) * 22
        : ball?.extraType === "WD"
          ? 20
          : 0);
    const keeperY = Math.min(h - 14, g.bottomY + 34);
    this.drawCharacter(ctx, keeperX, keeperY, bowlKit, {
      role: "keeper",
      heightPx: 34 * scale,
      stridePhase: 0,
      batAngle: 0,
      bowlArmAngle: 0,
      facingDir: 1,
      armsRaised: this.celebrationKind === "wicket" && progress > 0.36,
      diving: isKeeperDive && progress > 0.28 && progress < 0.46,
      diveDir: 1,
      recoil: 0,
    });

    if (ball) {
      this.drawBallJourney(
        ctx,
        g,
        ball,
        progress,
        now,
        { x: bowlerX + 4, y: bowlerY - 18 * scale },
        targetEnd,
        chaseIds[0] ?? null,
        keeperY,
      );
    }

    this.drawParticles(ctx);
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
    ctx.translate(x - pose.recoil * pose.facingDir, footY);

    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.beginPath();
    ctx.ellipse(0, 1.5, h * 0.33, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pose.diving) {
      ctx.translate(0, -h * 0.25);
      ctx.rotate(pose.diveDir * 1.18);
    }

    const crouch = pose.role === "keeper" ? h * 0.1 : 0;
    const stride = Math.sin(pose.stridePhase) * h * 0.15;
    const hipY = -legH + crouch;
    const shoulderY = hipY - torsoH;
    const headY = shoulderY - headR * 0.92;

    ctx.strokeStyle = kit.pants;
    ctx.lineWidth = Math.max(2.8, h * 0.13);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.26, hipY);
    ctx.lineTo(-torsoW * 0.32 - stride * 0.6, -1);
    ctx.moveTo(torsoW * 0.26, hipY);
    ctx.lineTo(torsoW * 0.32 + stride * 0.6, -1);
    ctx.stroke();

    if (
      pose.role === "striker" ||
      pose.role === "nonStriker" ||
      pose.role === "keeper"
    ) {
      ctx.fillStyle = "#F1F5F9";
      ctx.fillRect(-torsoW * 0.44, hipY + legH * 0.22, torsoW * 0.28, legH * 0.56);
      ctx.fillRect(torsoW * 0.16, hipY + legH * 0.22, torsoW * 0.28, legH * 0.56);
    }

    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath();
    ctx.arc(-torsoW * 0.32 - stride * 0.6, -1, 1.9, 0, Math.PI * 2);
    ctx.arc(torsoW * 0.32 + stride * 0.6, -1, 1.9, 0, Math.PI * 2);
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

    ctx.strokeStyle = kit.collar;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, shoulderY + 1.5, torsoW * 0.18, 0, Math.PI);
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
      ctx.lineTo(0, -h * 0.3);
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
    } else if (pose.role === "striker" || pose.role === "nonStriker") {
      ctx.save();
      ctx.translate(torsoW * 0.22 * pose.facingDir, hipY - torsoH * 0.15);
      ctx.rotate(pose.batAngle);
      ctx.strokeStyle = "#5C3D24";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, h * 0.22);
      ctx.stroke();
      ctx.fillStyle = "#E5C185";
      ctx.fillRect(-2.5, h * 0.2, 5, h * 0.42);
      ctx.restore();
    } else {
      const armSwing = Math.sin(pose.stridePhase) * h * 0.12;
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

    if (
      pose.role === "striker" ||
      pose.role === "nonStriker" ||
      pose.role === "keeper"
    ) {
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
    g: ReturnType<HawkEyeEngine["getStadiumGeometry"]>,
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
    g: ReturnType<HawkEyeEngine["getStadiumGeometry"]>,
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
        ctx.strokeStyle = s.isBail ? "#FF3B4E" : "#E11D48";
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
    ctx.strokeStyle = "#F5B800";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(cx - 5.5, baseY - heightPx);
    ctx.lineTo(cx + 5.5, baseY - heightPx);
    ctx.stroke();
  }

  private drawBallJourney(
    ctx: CanvasRenderingContext2D,
    g: ReturnType<HawkEyeEngine["getStadiumGeometry"]>,
    ball: BallRecord,
    progress: number,
    now: number,
    release: Point2D,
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
    const impactX = ball.isWicket ? g.cx : g.cx + seamOffset * 0.25;
    const impactY = g.bottomY - 6;

    const pitchT = clamp((progress - 0.08) / 0.16, 0, 1);
    const seamT = clamp((progress - 0.24) / 0.07, 0, 1);
    const shotT = clamp((progress - 0.31) / 0.26, 0, 1);

    const traceColor = ball.isWicket
      ? "#E11D48"
      : ball.runs === 4 || ball.runs === 6
        ? "#F5B800"
        : ball.runs > 0
          ? "#00E599"
          : "#F3F6FA";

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
        ? "rgba(225,29,72,0.85)"
        : "rgba(245,184,0,0.82)";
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
        ctx.quadraticCurveTo(
          (impactX + groundX) * 0.5,
          (impactY + groundY) * 0.5 - arcLift * 1.25,
          groundX,
          ballY,
        );
      } else {
        ctx.lineTo(groundX, ballY);
      }
      ctx.stroke();

      ctx.fillStyle = ball.runs >= 4 ? "#FEF3C7" : traceColor;
      ctx.beginPath();
      ctx.arc(groundX, ballY, isSix ? 3.5 + Math.sin(ease * Math.PI) * 2.2 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      if (ball.runs >= 1 && ball.runs <= 3 && progress > 0.58 && leadFielderId !== null) {
        const retT = easeOutCubic(clamp((progress - 0.58) / 0.24, 0, 1));
        const rx = lerp(targetEnd.x, g.cx, retT);
        const ry = lerp(targetEnd.y, keeperY - 12, retT);
        ctx.strokeStyle = "rgba(0,229,153,0.78)";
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

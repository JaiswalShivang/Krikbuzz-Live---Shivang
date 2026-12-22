import type { BallRecord } from "@/types/krikbuzz";

export type HawkEyeMode = "pitch" | "wagon";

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

interface WagonRay {
  readonly seq: number;
  readonly angleRad: number;
  readonly distanceRatio: number;
  readonly runs: number;
  readonly isWicket: boolean;
  readonly meters: number;
}

const DURATION_MS = 2200;
const TAKEOVER_HOLD_MS = 1600;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function deriveShotAngle(ball: BallRecord): number {
  const text = `${ball.commentary ?? ""} ${ball.wicketType ?? ""}`.toLowerCase();
  const jitter = ((ball.seq * 37) % 19) - 9;
  let deg = 0;

  if (text.includes("cover") || text.includes("extra")) {
    deg = -45 + jitter;
  } else if (text.includes("point") || text.includes("cut") || text.includes("slash")) {
    deg = -92 + jitter;
  } else if (text.includes("third") || text.includes("edge") || text.includes("behind")) {
    deg = -138 + jitter;
  } else if (text.includes("straight") || text.includes("long-on") || text.includes("long-off") || text.includes("down the ground")) {
    deg = (ball.seq % 2 === 0 ? -12 : 12) + jitter * 0.5;
  } else if (text.includes("mid-wicket") || text.includes("pull") || text.includes("slog") || text.includes("cow")) {
    deg = 66 + jitter;
  } else if (text.includes("fine") || text.includes("glance") || text.includes("flick") || text.includes("pad")) {
    deg = 132 + jitter;
  } else {
    const fallback = [-52, -95, 58, 128, -22, 26, -134, 88];
    deg = fallback[ball.seq % fallback.length]!;
  }

  return (deg * Math.PI) / 180;
}

function deriveLengthZone(ball: BallRecord): {
  readonly label: string;
  readonly ratio: number;
} {
  const text = `${ball.commentary ?? ""} ${ball.wicketType ?? ""}`.toLowerCase();
  if (text.includes("yorker") || ball.wicketType === "lbw" || ball.wicketType === "bowled") {
    return { label: "YORKER", ratio: 0.86 };
  }
  if (text.includes("full") || text.includes("drive") || ball.runs === 4) {
    return { label: "FULL", ratio: 0.72 };
  }
  if (text.includes("short") || text.includes("pull") || text.includes("bouncer") || ball.runs === 6) {
    return { label: "SHORT", ratio: 0.36 };
  }
  return { label: "GOOD", ratio: 0.56 };
}

function deriveSixMeters(ball: BallRecord): number {
  return 78 + ((ball.seq * 13 + ball.runs * 5) % 24);
}

export class HawkEyeEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: HawkEyeCallbacks;
  private readonly observer: ResizeObserver;

  private width = 640;
  private height = 360;
  private dpr = 1;
  private rafId: number | null = null;
  private destroyed = false;
  private reducedMotion = false;
  private mode: HawkEyeMode = "pitch";

  private battingTeam = "IND";
  private bowlingTeam = "AUS";
  private currentInnings = 1;
  private lastProcessedSeq = 0;

  private activeBall: BallRecord | null = null;
  private animStartMs = 0;
  private takeoverTimer: ReturnType<typeof setTimeout> | null = null;
  private takeoverId = 0;
  private wagonHistory: WagonRay[] = [];

  constructor(canvas: HTMLCanvasElement, callbacks: HawkEyeCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context unavailable");
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.startLoop();
  }

  setMode(mode: HawkEyeMode): void {
    this.mode = mode;
    this.drawFrame(performance.now());
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.drawFrame(performance.now());
  }

  resetSequence(): void {
    this.lastProcessedSeq = 0;
    this.activeBall = null;
    this.wagonHistory = [];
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
    const latest = balls.length > 0 ? balls[balls.length - 1]! : null;
    const nextInnings = latest?.innings ?? 1;
    if (nextInnings !== this.currentInnings) {
      this.currentInnings = nextInnings;
      this.wagonHistory = [];
    }

    const inningsBalls = balls.filter((b) => b.innings === this.currentInnings);
    this.wagonHistory = inningsBalls
      .filter((b) => b.runs > 0 || b.isWicket)
      .slice(-24)
      .map((b) => ({
        seq: b.seq,
        angleRad: deriveShotAngle(b),
        distanceRatio:
          b.runs === 6
            ? 0.98
            : b.runs === 4
              ? 0.88
              : b.isWicket
                ? 0.24
                : 0.38 + (b.runs * 0.12),
        runs: b.runs,
        isWicket: b.isWicket,
        meters: deriveSixMeters(b),
      }));
  }

  enqueueBall(ball: BallRecord, skipAnimation = false): void {
    if (ball.seq <= this.lastProcessedSeq) {
      return;
    }
    this.lastProcessedSeq = ball.seq;
    this.activeBall = ball;
    this.animStartMs = performance.now();

    const zone = deriveLengthZone(ball);
    const speedKph = 132 + ((ball.seq * 7) % 16);
    this.callbacks.onTelemetryLabel?.(
      `${zone.label} · ${speedKph} KPH · ${ball.bowler.toUpperCase()}`,
    );

    if (!skipAnimation) {
      this.triggerTakeoverIfNeeded(ball);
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

  private triggerTakeoverIfNeeded(ball: BallRecord): void {
    let takeover: KineticTakeover | null = null;
    this.takeoverId += 1;
    const id = this.takeoverId;

    if (ball.isWicket) {
      const modeLabel = (ball.wicketType ?? "OUT").toUpperCase();
      takeover = {
        id,
        kind: "WICKET",
        headline: "OUT",
        subline: `${ball.batter.toUpperCase()} · ${modeLabel} b ${ball.bowler.toUpperCase()}`,
        metric: "WICKET",
      };
    } else if (ball.runs === 6) {
      const meters = deriveSixMeters(ball);
      takeover = {
        id,
        kind: "SIX",
        headline: "MAXIMUM · 6",
        subline: ball.commentary ?? `${ball.batter.toUpperCase()} CLEARS THE ROPE`,
        metric: `${meters} METRES`,
      };
    } else if (ball.runs === 4) {
      takeover = {
        id,
        kind: "FOUR",
        headline: "FOUR",
        subline: ball.commentary ?? `${ball.batter.toUpperCase()} FINDS THE BOUNDARY`,
        metric: "BOUNDARY",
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
      this.drawFrame(now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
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

    ctx.fillStyle = "#060709";
    ctx.fillRect(0, 0, w, h);

    const progress =
      this.reducedMotion || !this.activeBall
        ? 1
        : clamp((now - this.animStartMs) / DURATION_MS, 0, 1);

    if (this.mode === "pitch") {
      this.drawPitchMap(ctx, w, h, progress, now);
    } else {
      this.drawWagonWheel(ctx, w, h, progress, now);
    }

    ctx.restore();
  }

  private drawPitchMap(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    progress: number,
    now: number,
  ): void {
    const topY = h * 0.14;
    const bottomY = h * 0.88;
    const centerX = w * 0.5;
    const topHalfW = w * 0.085;
    const bottomHalfW = w * 0.24;

    const gridGlow = ctx.createRadialGradient(
      centerX,
      h * 0.5,
      10,
      centerX,
      h * 0.5,
      w * 0.55,
    );
    gridGlow.addColorStop(0, "rgba(255,255,255,0.035)");
    gridGlow.addColorStop(1, "rgba(6,7,9,0)");
    ctx.fillStyle = gridGlow;
    ctx.fillRect(0, 0, w, h);

    const interpHalfW = (t: number) => topHalfW + (bottomHalfW - topHalfW) * t;
    const interpY = (t: number) => topY + (bottomY - topY) * t;

    const zones: readonly { label: string; start: number; end: number; fill: string }[] = [
      { label: "SHORT", start: 0.18, end: 0.44, fill: "rgba(255,255,255,0.015)" },
      { label: "GOOD", start: 0.44, end: 0.68, fill: "rgba(255,255,255,0.03)" },
      { label: "FULL", start: 0.68, end: 0.83, fill: "rgba(245,184,0,0.035)" },
      { label: "YORKER", start: 0.83, end: 0.94, fill: "rgba(225,29,72,0.045)" },
    ];

    for (const z of zones) {
      const y1 = interpY(z.start);
      const y2 = interpY(z.end);
      const hw1 = interpHalfW(z.start);
      const hw2 = interpHalfW(z.end);
      ctx.beginPath();
      ctx.moveTo(centerX - hw1, y1);
      ctx.lineTo(centerX + hw1, y1);
      ctx.lineTo(centerX + hw2, y2);
      ctx.lineTo(centerX - hw2, y2);
      ctx.closePath();
      ctx.fillStyle = z.fill;
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(centerX - hw1, y1);
      ctx.lineTo(centerX + hw1, y1);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.34)";
      ctx.font = "600 9px monospace";
      ctx.textAlign = "right";
      ctx.fillText(z.label, centerX - hw1 - 10, (y1 + y2) * 0.5 + 3);
    }

    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(centerX - topHalfW, topY);
    ctx.lineTo(centerX + topHalfW, topY);
    ctx.lineTo(centerX + bottomHalfW, bottomY);
    ctx.lineTo(centerX - bottomHalfW, bottomY);
    ctx.closePath();
    ctx.stroke();

    const poppingY = interpY(0.92);
    const poppingHW = interpHalfW(0.92) * 1.18;
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(centerX - poppingHW, poppingY);
    ctx.lineTo(centerX + poppingHW, poppingY);
    ctx.stroke();

    this.drawStumpsWireframe(ctx, centerX, topY, 12, false, 0);

    const ball = this.activeBall;
    const isWicketHit =
      Boolean(ball?.isWicket) &&
      (ball?.wicketType === "bowled" || ball?.wicketType === "lbw" || !ball?.wicketType);
    const shatterT = isWicketHit ? clamp((progress - 0.56) / 0.35, 0, 1) : 0;
    this.drawStumpsWireframe(ctx, centerX, bottomY - 6, 22, isWicketHit && progress > 0.55, shatterT);

    if (!ball) {
      return;
    }

    const zone = deriveLengthZone(ball);
    const bounceT = zone.ratio;
    const bounceY = interpY(bounceT);
    const seamOffset =
      ball.extraType === "WD"
        ? 44
        : ball.extraType === "NB"
          ? -24
          : ((ball.seq % 5) - 2) * 8;
    const releaseX = centerX + ((ball.seq % 2 === 0 ? -1 : 1) * topHalfW * 0.48);
    const releaseY = topY - 12;
    const bounceX = centerX + seamOffset * 0.45;
    const endX =
      ball.runs === 4 || ball.runs === 6
        ? centerX + Math.sin(deriveShotAngle(ball)) * w * 0.42
        : ball.isWicket
          ? centerX + (isWicketHit ? 0 : 28)
          : centerX + seamOffset;
    const endY =
      ball.runs === 6
        ? h * 0.08
        : ball.runs === 4
          ? h * 0.25
          : bottomY - 18;

    const traceColor = ball.isWicket
      ? "#E11D48"
      : ball.runs === 4 || ball.runs === 6
        ? "#F5B800"
        : "#F3F6FA";

    const pitchPhase = clamp(progress / 0.55, 0, 1);
    const shotPhase = clamp((progress - 0.55) / 0.45, 0, 1);

    ctx.strokeStyle = traceColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(releaseX, releaseY);
    const curPitchX = releaseX + (bounceX - releaseX) * pitchPhase;
    const curPitchY =
      releaseY +
      (bounceY - releaseY) * pitchPhase -
      Math.sin(pitchPhase * Math.PI) * 18;
    ctx.quadraticCurveTo(
      (releaseX + bounceX) * 0.5,
      (releaseY + bounceY) * 0.5 - 18,
      curPitchX,
      curPitchY,
    );
    ctx.stroke();

    if (pitchPhase >= 0.98) {
      const pulse = 5 + ((now * 0.02) % 10);
      ctx.strokeStyle = ball.isWicket
        ? "rgba(225,29,72,0.75)"
        : "rgba(245,184,0,0.75)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(bounceX, bounceY, pulse, pulse * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = traceColor;
      ctx.beginPath();
      ctx.ellipse(bounceX, bounceY, 3.5, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (shotPhase > 0) {
      const ease = easeOutCubic(shotPhase);
      const bx = bounceX + (endX - bounceX) * ease;
      const by = bounceY + (endY - bounceY) * ease - Math.sin(ease * Math.PI) * (ball.runs === 6 ? 48 : 8);

      ctx.strokeStyle = traceColor;
      ctx.lineWidth = ball.runs === 4 || ball.runs === 6 ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.moveTo(bounceX, bounceY);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.fillStyle = traceColor;
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = traceColor;
      ctx.beginPath();
      ctx.arc(curPitchX, curPitchY, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawStumpsWireframe(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    heightPx: number,
    broken: boolean,
    shatterT: number,
  ): void {
    const offsets = [-6, 0, 6];
    ctx.lineWidth = 1.6;
    for (let i = 0; i < offsets.length; i += 1) {
      const ox = offsets[i]!;
      const tilt = broken ? (i - 0.5) * shatterT * 0.65 : 0;
      const dx = broken ? (i - 1) * shatterT * 12 : 0;
      const dy = broken ? -shatterT * 6 : 0;
      ctx.strokeStyle = broken ? "#E11D48" : "rgba(243,246,250,0.65)";
      ctx.save();
      ctx.translate(cx + ox + dx, baseY + dy);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -heightPx);
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = broken ? "#FF3B4E" : "rgba(245,184,0,0.8)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 7, baseY - heightPx - (broken ? shatterT * 18 : 0));
    ctx.lineTo(cx + 7, baseY - heightPx - (broken ? shatterT * 12 : 0));
    ctx.stroke();
  }

  private drawWagonWheel(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    progress: number,
    now: number,
  ): void {
    const cx = w * 0.5;
    const cy = h * 0.52;
    const radius = Math.min(w, h) * 0.42;

    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255,255,255,0.38)";
    ctx.font = "600 9px monospace";
    ctx.textAlign = "left";
    ctx.fillText("30 YD", cx + radius * 0.52 + 4, cy - 4);
    ctx.fillText("70 M", cx + radius + 4, cy - 4);

    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(cx - 3, cy - 12, 6, 24);

    for (let i = 0; i < this.wagonHistory.length; i += 1) {
      const ray = this.wagonHistory[i]!;
      const isLatest = this.activeBall?.seq === ray.seq;
      const t = isLatest ? easeOutCubic(progress) : 1;
      const r = radius * ray.distanceRatio * t;
      const tx = cx + Math.sin(ray.angleRad) * r;
      const ty = cy - Math.cos(ray.angleRad) * r;

      if (ray.isWicket) {
        ctx.fillStyle = "#E11D48";
        ctx.beginPath();
        ctx.arc(tx, ty, isLatest ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (ray.runs === 6) {
        ctx.strokeStyle = isLatest ? "#FBBF24" : "rgba(245,184,0,0.65)";
        ctx.lineWidth = isLatest ? 2.4 : 1.5;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isLatest || i >= this.wagonHistory.length - 3) {
          ctx.fillStyle = "#FBBF24";
          ctx.font = "700 9px monospace";
          ctx.textAlign = "center";
          ctx.fillText(`${ray.meters}m`, tx, ty - 6);
        }
      } else if (ray.runs === 4) {
        ctx.strokeStyle = isLatest ? "#F5B800" : "rgba(245,184,0,0.5)";
        ctx.lineWidth = isLatest ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      } else {
        ctx.strokeStyle = isLatest
          ? "rgba(243,246,250,0.85)"
          : "rgba(243,246,250,0.22)";
        ctx.lineWidth = isLatest ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      if (isLatest) {
        const ring = 4 + ((now * 0.015) % 8);
        ctx.strokeStyle = ray.runs >= 4 ? "#F5B800" : "#F3F6FA";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(tx, ty, ring, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}

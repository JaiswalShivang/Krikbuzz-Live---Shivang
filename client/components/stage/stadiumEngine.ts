import type { BallRecord } from "@/types/krikbuzz";

export type StageOutcomeKind =
  | "DOT"
  | "SINGLE"
  | "DOUBLE"
  | "TRIPLE"
  | "FOUR"
  | "SIX"
  | "WICKET_BOWLED"
  | "WICKET_CAUGHT"
  | "WIDE"
  | "NO_BALL"
  | "OVER_COMPLETE";

export interface StageLowerThird {
  readonly kind: "FOUR" | "SIX" | "WICKET" | "OVER" | "WIDE" | "NO_BALL";
  readonly headline: string;
  readonly subline: string;
  readonly badge: string | null;
}

export interface StageEngineCallbacks {
  readonly onLowerThird: (banner: StageLowerThird | null) => void;
  readonly onActiveOutcome: (label: string | null) => void;
}

interface Vec2 {
  x: number;
  y: number;
}

interface Spectator {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly tier: number;
  readonly color: string;
  readonly phase: number;
  readonly freq: number;
  readonly hasFlag: boolean;
  readonly flagColor: string;
  readonly flashSeed: number;
  readonly isTeamA: boolean;
  readonly isTeamB: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  glow: boolean;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface BrokenStump {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  vAngle: number;
  isBail: boolean;
  length: number;
  color: string;
}

interface Fielder {
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  diveX: number;
  diveTilt: number;
  stride: number;
}

interface ActivePlay {
  readonly seq: number;
  readonly kind: StageOutcomeKind;
  readonly ball: BallRecord;
  readonly startedAt: number;
  readonly bouncePoint: Vec2;
  readonly targetPoint: Vec2;
  readonly impactAngle: number;
  readonly fieldDir: number;
  readonly distanceMeters: number;
  readonly chasingIndices: readonly number[];
  readonly trail: Array<{ x: number; y: number; z: number }>;
  bounceTriggered: boolean;
  impactTriggered: boolean;
  ropeHitTriggered: boolean;
  lowerThirdSent: boolean;
  overRuns: number;
  overWickets: number;
  battingScoreText: string;
}

type CrowdMood = "calm" | "wave" | "erupt";

const LOGICAL_W = 960;
const LOGICAL_H = 540;
const OVAL_CX = 480;
const OVAL_CY = 316;
const OVAL_RX = 410;
const OVAL_RY = 178;
const PITCH_FAR_Y = 200;
const PITCH_NEAR_Y = 372;
const BOWLER_START_Y = 176;
const BOWLER_RELEASE_X = 468;
const BATTER_X = 456;
const BATTER_Y = 350;
const STUMP_NEAR_X = 480;
const STUMP_NEAR_Y = 372;
const STUMP_FAR_X = 480;
const STUMP_FAR_Y = 204;
const KEEPER_X = 482;
const KEEPER_Y = 414;
const PLAY_DURATION = 2.45;
const DELIVERY_END = 0.52;
const SHOT_END = 1.38;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function teamPrimary(team: string): string {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return "#1D7AFC";
  }
  if (upper === "AUS") {
    return "#FACC15";
  }
  return "#38BDF8";
}

function teamSecondary(team: string): string {
  const upper = team.toUpperCase();
  if (upper === "IND") {
    return "#1E3A8A";
  }
  if (upper === "AUS") {
    return "#14532D";
  }
  return "#334155";
}

function stripOverPrefix(text: string): string {
  return text.replace(/^\s*\d+\.\d+\s*[:\-–—]\s*/, "").trim();
}

export function resolveShotZoneDegrees(ball: Pick<BallRecord, "commentary" | "wicketType" | "seq">): number {
  const raw = `${ball.commentary ?? ""} ${ball.wicketType ?? ""}`.toLowerCase();
  const seed = (ball.seq * 2654435761) >>> 0;
  const jitter = (seed % 1000) / 1000;

  if (raw.includes("extra cover") || raw.includes("cover")) {
    return lerp(-55, -35, jitter);
  }
  if (
    raw.includes("point") ||
    raw.includes("cut") ||
    raw.includes("square") ||
    raw.includes("slashed")
  ) {
    return lerp(-105, -80, jitter);
  }
  if (
    raw.includes("third man") ||
    raw.includes("edge") ||
    raw.includes("behind")
  ) {
    return lerp(-145, -125, jitter);
  }
  if (
    raw.includes("straight") ||
    raw.includes("down the ground") ||
    raw.includes("long-on") ||
    raw.includes("long on") ||
    raw.includes("long-off") ||
    raw.includes("long off")
  ) {
    return lerp(-15, 15, jitter);
  }
  if (
    raw.includes("mid-wicket") ||
    raw.includes("mid wicket") ||
    raw.includes("pull") ||
    raw.includes("cow corner") ||
    raw.includes("slog")
  ) {
    return lerp(45, 90, jitter);
  }
  if (
    raw.includes("fine leg") ||
    raw.includes("pads") ||
    raw.includes("glance") ||
    raw.includes("flick")
  ) {
    return lerp(115, 150, jitter);
  }

  const slots = [-132, -92, -46, -6, 12, 64, 82, 130];
  return slots[seed % slots.length]!;
}

function zoneDegToCanvasRad(degFromStraight: number): number {
  return -Math.PI / 2 + (degFromStraight * Math.PI) / 180;
}

function classifyBall(ball: BallRecord): StageOutcomeKind {
  if (ball.isWicket) {
    const wt = (ball.wicketType ?? "").toUpperCase();
    if (wt.includes("CAUGHT") || wt.includes("STUMPED")) {
      return "WICKET_CAUGHT";
    }
    return "WICKET_BOWLED";
  }
  if (ball.extraType === "WD") {
    return "WIDE";
  }
  if (ball.extraType === "NB") {
    return "NO_BALL";
  }
  if (ball.runs === 6) {
    return "SIX";
  }
  if (ball.runs === 4) {
    return "FOUR";
  }
  if (ball.runs === 3) {
    return "TRIPLE";
  }
  if (ball.runs === 2) {
    return "DOUBLE";
  }
  if (ball.runs === 1) {
    return "SINGLE";
  }
  return "DOT";
}

function outcomeTag(ball: BallRecord, kind: StageOutcomeKind): string {
  const overPrefix = `${ball.over}.${ball.ballInOver}`;
  switch (kind) {
    case "SIX":
      return `${overPrefix} · SIX`;
    case "FOUR":
      return `${overPrefix} · FOUR`;
    case "WICKET_BOWLED":
    case "WICKET_CAUGHT":
      return `${overPrefix} · WICKET`;
    case "WIDE":
      return `${overPrefix} · WIDE`;
    case "NO_BALL":
      return `${overPrefix} · NO BALL`;
    case "SINGLE":
      return `${overPrefix} · 1 RUN`;
    case "DOUBLE":
      return `${overPrefix} · 2 RUNS`;
    case "TRIPLE":
      return `${overPrefix} · 3 RUNS`;
    default:
      return `${overPrefix} · DOT`;
  }
}

function buildCrowd(battingTeam: string, bowlingTeam: string): Spectator[] {
  const list: Spectator[] = [];
  const colorA = teamPrimary(battingTeam);
  const colorB = teamPrimary(bowlingTeam);
  const neutrals = ["#E2E8F0", "#94A3B8"];

  const tiers = [
    { rx: 430, ry: 196, cy: 306, count: 72 },
    { rx: 458, ry: 218, cy: 292, count: 80 },
    { rx: 488, ry: 242, cy: 278, count: 88 },
  ];

  let seed = 4099;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let flagsRemaining = 22;
  const flagInterval = Math.max(1, Math.floor(220 / flagsRemaining));
  let counter = 0;

  tiers.forEach((tier, tierIdx) => {
    for (let i = 0; i < tier.count; i += 1) {
      const t = i / Math.max(1, tier.count - 1);
      const angle = lerp(Math.PI * 1.03, Math.PI * 1.97, t);
      const x = OVAL_CX + Math.cos(angle) * tier.rx + (rand() - 0.5) * 5;
      const y = tier.cy + Math.sin(angle) * tier.ry + (rand() - 0.5) * 4;
      if (y < 22 || x < 10 || x > LOGICAL_W - 10) {
        continue;
      }
      counter += 1;
      const pick = rand();
      const isTeamA = pick < 0.46;
      const isTeamB = pick >= 0.46 && pick < 0.86;
      const color = isTeamA
        ? colorA
        : isTeamB
          ? colorB
          : neutrals[Math.floor(rand() * neutrals.length)]!;
      const hasFlag = flagsRemaining > 0 && counter % flagInterval === 0;
      if (hasFlag) {
        flagsRemaining -= 1;
      }
      list.push({
        x,
        y,
        angle,
        tier: tierIdx,
        color,
        phase: rand() * Math.PI * 2,
        freq: 2.4 + rand() * 1.8,
        hasFlag,
        flagColor: isTeamA ? colorA : colorB,
        flashSeed: rand(),
        isTeamA,
        isTeamB,
      });
    }
  });

  return list;
}

function buildFielders(): Fielder[] {
  return [
    { baseX: 298, baseY: 296, x: 298, y: 296, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 662, baseY: 298, x: 662, y: 298, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 196, baseY: 368, x: 196, y: 368, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 764, baseY: 368, x: 764, y: 368, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 342, baseY: 198, x: 342, y: 198, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 618, baseY: 198, x: 618, y: 198, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 480, baseY: 162, x: 480, y: 162, diveX: 0, diveTilt: 0, stride: 0 },
    { baseX: 366, baseY: 422, x: 366, y: 422, diveX: 0, diveTilt: 0, stride: 0 },
  ];
}

function pickNearestFielders(
  fielders: readonly Fielder[],
  target: Vec2,
  count: number,
): number[] {
  return fielders
    .map((f, index) => ({
      index,
      dist: Math.hypot(f.baseX - target.x, f.baseY - target.y),
    }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, count)
    .map((item) => item.index);
}

function buildBannerPayload(
  play: ActivePlay,
  battingTeam: string,
  allBalls: readonly BallRecord[],
): StageLowerThird | null {
  const { ball, kind, distanceMeters } = play;
  const cleanLiveCommentary = ball.commentary
    ? stripOverPrefix(ball.commentary)
    : null;

  if (kind === "WICKET_BOWLED" || kind === "WICKET_CAUGHT") {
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
    const dismissal = ball.wicketType
      ? ball.wicketType.replace(/_/g, " ").toUpperCase()
      : kind === "WICKET_CAUGHT"
        ? "CAUGHT BEHIND"
        : "BOWLED";
    const summaryLine =
      kind === "WICKET_CAUGHT"
        ? `${ball.batter} c Keeper b ${ball.bowler} · ${batterRuns} (${batterBalls}b)`
        : `${ball.batter} b ${ball.bowler} · ${batterRuns} (${batterBalls}b)`;
    return {
      kind: "WICKET",
      headline: `WICKET · ${dismissal}`,
      subline: cleanLiveCommentary ? `${summaryLine} — ${cleanLiveCommentary}` : summaryLine,
      badge: "OUT",
    };
  }
  if (kind === "SIX") {
    return {
      kind: "SIX",
      headline: "MAXIMUM · SIX RUNS",
      subline:
        cleanLiveCommentary ??
        `${ball.batter} off ${ball.bowler} cleared the boundary`,
      badge: `${distanceMeters}m`,
    };
  }
  if (kind === "FOUR") {
    return {
      kind: "FOUR",
      headline: "FOUR · BOUNDARY",
      subline:
        cleanLiveCommentary ??
        `${ball.batter} off ${ball.bowler} raced to the rope`,
      badge: "4",
    };
  }
  if (kind === "WIDE") {
    return {
      kind: "WIDE",
      headline: "WIDE BALL",
      subline: cleanLiveCommentary ?? `${ball.bowler} drifted outside the guideline`,
      badge: "+1",
    };
  }
  if (kind === "NO_BALL") {
    return {
      kind: "NO_BALL",
      headline: "NO BALL · FREE HIT",
      subline: cleanLiveCommentary ?? `${ball.bowler} overstepped the popping crease`,
      badge: "NB",
    };
  }
  if (ball.isLegal && ball.ballInOver === 6) {
    return {
      kind: "OVER",
      headline: `OVER COMPLETE · ${play.overRuns} RUNS · ${play.overWickets} WKT`,
      subline: `${battingTeam} ${play.battingScoreText}`,
      badge: `OV ${ball.over + 1}`,
    };
  }
  return null;
}

export class StadiumEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: StageEngineCallbacks;
  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsedClock = 0;
  private dpr = 1;
  private cssW = 960;
  private cssH = 540;
  private reducedMotion = false;
  private destroyed = false;

  private battingTeam = "IND";
  private bowlingTeam = "AUS";
  private allBalls: readonly BallRecord[] = [];
  private crowd: Spectator[] = [];
  private fielders: Fielder[] = buildFielders();
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private brokenStumps: BrokenStump[] = [];

  private activePlay: ActivePlay | null = null;
  private lastSeqPlayed = 0;
  private crowdMood: CrowdMood = "calm";
  private crowdMoodUntil = 0;
  private crowdTeamBias: "both" | "bowling" = "both";
  private waveOriginAngle = -Math.PI / 2;
  private waveStart = 0;
  private ledMode: "idle" | "gold" | "crimson" = "idle";
  private ledPulseAngle = -Math.PI / 2;
  private ledModeUntil = 0;
  private shakeIntensity = 0;
  private floodlightBoost = 0;
  private stadiumDim = 0;
  private extraHighlight: "none" | "wide" | "noball" = "none";
  private extraHighlightUntil = 0;
  private bowlerCelebrateUntil = 0;
  private lowerThirdTimer: ReturnType<typeof setTimeout> | null = null;

  private ballX = BOWLER_RELEASE_X;
  private ballY = PITCH_FAR_Y;
  private ballZ = 18;
  private ballVisible = false;
  private ballColor = "#F8FAFC";
  private throwBallActive = false;
  private throwProgress = 0;
  private throwStart: Vec2 = { x: 0, y: 0 };

  private bowlerArmAngle = -0.3;
  private bowlerRunOffset = 0;
  private bowlerStride = 0;
  private batterSwingAngle = 0;
  private batterStrideX = 0;
  private keeperDiveX = 0;
  private nonStrikerOffset = 0;
  private strikerRunOffset = 0;

  private readonly handleVisibility = () => {
    if (document.hidden) {
      this.stopLoop();
    } else if (!this.destroyed) {
      this.lastFrameMs = performance.now();
      this.startLoop();
    }
  };

  constructor(canvas: HTMLCanvasElement, callbacks: StageEngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to initialize 2D canvas context");
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.crowd = buildCrowd(this.battingTeam, this.bowlingTeam);

    this.resizeObserver = new ResizeObserver(() => {
      this.syncCanvasSize();
      this.renderFrame();
    });
    this.resizeObserver.observe(canvas);
    this.syncCanvasSize();

    document.addEventListener("visibilitychange", this.handleVisibility);
    this.renderFrame();
    if (!document.hidden) {
      this.lastFrameMs = performance.now();
      this.startLoop();
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.shakeIntensity = 0;
      this.particles = [];
    }
    this.renderFrame();
  }

  setMatchContext(
    battingTeam: string,
    bowlingTeam: string,
    balls: readonly BallRecord[],
  ): void {
    const teamsChanged =
      battingTeam !== this.battingTeam || bowlingTeam !== this.bowlingTeam;
    this.battingTeam = battingTeam;
    this.bowlingTeam = bowlingTeam;
    this.allBalls = balls;
    if (teamsChanged) {
      this.crowd = buildCrowd(battingTeam, bowlingTeam);
    }
  }

  updateBallCommentary(seq: number, commentary: string): void {
    if (!this.activePlay || this.activePlay.seq !== seq) {
      return;
    }
    const updatedBall: BallRecord = { ...this.activePlay.ball, commentary };
    this.activePlay = { ...this.activePlay, ball: updatedBall };
    if (this.activePlay.lowerThirdSent) {
      const refreshed = buildBannerPayload(
        this.activePlay,
        this.battingTeam,
        this.allBalls,
      );
      if (refreshed) {
        this.callbacks.onLowerThird(refreshed);
      }
    }
  }

  playBall(
    ball: BallRecord,
    options?: {
      force?: boolean;
      overRuns?: number;
      overWickets?: number;
      scoreText?: string;
    },
  ): void {
    if (!options?.force && ball.seq <= this.lastSeqPlayed) {
      return;
    }
    this.lastSeqPlayed = Math.max(this.lastSeqPlayed, ball.seq);
    const kind = classifyBall(ball);
    const seed = (ball.seq * 2654435761) >>> 0;
    const zoneDeg = resolveShotZoneDegrees(ball);
    const impactAngle = zoneDegToCanvasRad(zoneDeg);
    const fieldDir = zoneDeg < 0 ? -1 : 1;

    let targetPoint: Vec2 = {
      x: OVAL_CX + Math.cos(impactAngle) * 140,
      y: OVAL_CY + Math.sin(impactAngle) * 68,
    };
    let distanceMeters = 80 + (seed % 21);

    if (kind === "FOUR") {
      targetPoint = {
        x: OVAL_CX + Math.cos(impactAngle) * OVAL_RX,
        y: OVAL_CY + Math.sin(impactAngle) * OVAL_RY,
      };
    } else if (kind === "SIX") {
      targetPoint = {
        x: OVAL_CX + Math.cos(impactAngle) * (OVAL_RX + 70),
        y: Math.max(64, OVAL_CY + Math.sin(impactAngle) * (OVAL_RY + 52) - 18),
      };
      distanceMeters = 84 + (seed % 22);
    } else if (kind === "WICKET_BOWLED") {
      targetPoint = { x: STUMP_NEAR_X, y: STUMP_NEAR_Y };
    } else if (kind === "WICKET_CAUGHT") {
      targetPoint = { x: KEEPER_X + 14, y: KEEPER_Y - 12 };
    } else if (kind === "WIDE") {
      targetPoint = { x: 424, y: KEEPER_Y - 4 };
    } else if (kind === "NO_BALL") {
      targetPoint = { x: 492, y: KEEPER_Y - 8 };
    } else if (kind === "SINGLE" || kind === "DOUBLE" || kind === "TRIPLE") {
      const dist = kind === "SINGLE" ? 150 : kind === "DOUBLE" ? 235 : 300;
      targetPoint = {
        x: OVAL_CX + Math.cos(impactAngle) * dist,
        y: OVAL_CY + Math.sin(impactAngle) * (dist * 0.44),
      };
    } else {
      targetPoint = { x: 480 + fieldDir * 42, y: 332 };
    }

    const chasingIndices = pickNearestFielders(this.fielders, targetPoint, 2);

    this.brokenStumps = [];
    this.shockwaves = [];
    this.throwBallActive = false;
    this.throwProgress = 0;
    this.ballVisible = true;
    this.ballColor =
      kind === "WICKET_BOWLED" || kind === "WICKET_CAUGHT"
        ? "#FF4D60"
        : kind === "FOUR" || kind === "SIX"
          ? "#FDE047"
          : "#F8FAFC";
    this.keeperDiveX = 0;
    this.batterStrideX = 0;
    for (const f of this.fielders) {
      f.diveX = 0;
      f.diveTilt = 0;
    }

    this.activePlay = {
      seq: ball.seq,
      kind,
      ball,
      startedAt: this.elapsedClock,
      bouncePoint: {
        x: 480 + (kind === "WIDE" ? -18 : (seed % 7) - 3),
        y: lerp(PITCH_FAR_Y, PITCH_NEAR_Y, 0.72),
      },
      targetPoint,
      impactAngle,
      fieldDir,
      distanceMeters,
      chasingIndices,
      trail: [],
      bounceTriggered: false,
      impactTriggered: false,
      ropeHitTriggered: false,
      lowerThirdSent: false,
      overRuns: options?.overRuns ?? 0,
      overWickets: options?.overWickets ?? 0,
      battingScoreText: options?.scoreText ?? "",
    };

    this.callbacks.onActiveOutcome(outcomeTag(ball, kind));
    this.callbacks.onLowerThird(null);

    if (this.reducedMotion) {
      const banner = buildBannerPayload(
        this.activePlay,
        this.battingTeam,
        this.allBalls,
      );
      if (banner) {
        this.scheduleLowerThird(banner, 2400);
      }
      this.activePlay.lowerThirdSent = true;
      this.renderFrame();
    }
  }

  resetSequence(): void {
    this.lastSeqPlayed = 0;
    this.activePlay = null;
    this.brokenStumps = [];
    this.particles = [];
    this.shockwaves = [];
    this.ballVisible = false;
    this.ledMode = "idle";
    this.crowdMood = "calm";
    this.stadiumDim = 0;
    this.floodlightBoost = 0;
    this.callbacks.onLowerThird(null);
    this.callbacks.onActiveOutcome(null);
    this.renderFrame();
  }

  destroy(): void {
    this.destroyed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    document.removeEventListener("visibilitychange", this.handleVisibility);
    if (this.lowerThirdTimer) {
      clearTimeout(this.lowerThirdTimer);
      this.lowerThirdTimer = null;
    }
  }

  private scheduleLowerThird(banner: StageLowerThird, durationMs: number): void {
    this.callbacks.onLowerThird(banner);
    if (this.lowerThirdTimer) {
      clearTimeout(this.lowerThirdTimer);
    }
    this.lowerThirdTimer = setTimeout(() => {
      if (!this.destroyed) {
        this.callbacks.onLowerThird(null);
      }
    }, durationMs);
  }

  private syncCanvasSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(150, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.cssW === width && this.cssH === height && this.dpr === dpr) {
      return;
    }
    this.cssW = width;
    this.cssH = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
  }

  private startLoop(): void {
    if (this.rafId !== null || this.destroyed) {
      return;
    }
    const tick = (now: number) => {
      if (this.destroyed || document.hidden) {
        this.rafId = null;
        return;
      }
      const rawDt = (now - this.lastFrameMs) / 1000;
      this.lastFrameMs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.update(dt);
      this.renderFrame();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colors: readonly string[],
    speed: number,
    upwardBias: number,
    life: number,
    glow: boolean,
  ): void {
    if (this.reducedMotion) {
      return;
    }
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.52,
        vz: upwardBias + Math.random() * speed * 0.9,
        life: 0,
        maxLife: life * (0.65 + Math.random() * 0.55),
        size: 1.8 + Math.random() * 2.5,
        color: colors[i % colors.length]!,
        gravity: 220,
        glow,
      });
    }
  }

  private spawnPyroFountains(): void {
    if (this.reducedMotion) {
      return;
    }
    const angles = [
      Math.PI * 1.06,
      Math.PI * 1.18,
      Math.PI * 1.32,
      Math.PI * 1.44,
      Math.PI * 1.56,
      Math.PI * 1.68,
      Math.PI * 1.82,
      Math.PI * 1.94,
    ];
    for (const angle of angles) {
      const fx = OVAL_CX + Math.cos(angle) * (OVAL_RX + 10);
      const fy = OVAL_CY + Math.sin(angle) * (OVAL_RY + 8);
      for (let i = 0; i < 16; i += 1) {
        this.particles.push({
          x: fx + (Math.random() - 0.5) * 6,
          y: fy,
          z: 0,
          vx: (Math.random() - 0.5) * 38,
          vy: (Math.random() - 0.5) * 16,
          vz: 155 + Math.random() * 145,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.7,
          size: 1.9 + Math.random() * 2.3,
          color: i % 3 === 0 ? "#FEF08A" : i % 3 === 1 ? "#F59E0B" : "#F97316",
          gravity: 190,
          glow: true,
        });
      }
    }
  }

  private shatterStumps(): void {
    this.brokenStumps = [
      {
        x: STUMP_NEAR_X - 7,
        y: STUMP_NEAR_Y,
        z: 10,
        vx: -54,
        vy: 36,
        vz: 120,
        angle: -0.15,
        vAngle: -10,
        isBail: false,
        length: 22,
        color: "#FF3B4E",
      },
      {
        x: STUMP_NEAR_X,
        y: STUMP_NEAR_Y,
        z: 12,
        vx: 16,
        vy: 60,
        vz: 150,
        angle: 0.1,
        vAngle: 13,
        isBail: false,
        length: 23,
        color: "#FF3B4E",
      },
      {
        x: STUMP_NEAR_X + 7,
        y: STUMP_NEAR_Y,
        z: 10,
        vx: 62,
        vy: 40,
        vz: 126,
        angle: 0.2,
        vAngle: 11,
        isBail: false,
        length: 22,
        color: "#F8FAFC",
      },
      {
        x: STUMP_NEAR_X - 4,
        y: STUMP_NEAR_Y,
        z: 24,
        vx: -105,
        vy: 50,
        vz: 205,
        angle: 0,
        vAngle: -22,
        isBail: true,
        length: 10,
        color: "#FF6B7B",
      },
      {
        x: STUMP_NEAR_X + 4,
        y: STUMP_NEAR_Y,
        z: 24,
        vx: 114,
        vy: 58,
        vz: 215,
        angle: 0,
        vAngle: 24,
        isBail: true,
        length: 10,
        color: "#FF6B7B",
      },
    ];
  }

  private update(dt: number): void {
    this.elapsedClock += dt;

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 10);
    this.floodlightBoost = Math.max(0, this.floodlightBoost - dt * 1.05);
    if (this.elapsedClock > this.ledModeUntil) {
      this.ledMode = "idle";
      this.stadiumDim = Math.max(0, this.stadiumDim - dt * 1.2);
    }
    if (this.elapsedClock > this.crowdMoodUntil) {
      this.crowdMood = "calm";
      this.crowdTeamBias = "both";
    }
    if (this.elapsedClock > this.extraHighlightUntil) {
      this.extraHighlight = "none";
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
      p.vz -= p.gravity * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      if (p.z === 0 && p.vz < 0) {
        p.vz *= -0.35;
        p.vx *= 0.72;
        p.vy *= 0.72;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = this.shockwaves[i]!;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      sw.radius = lerp(8, sw.maxRadius, easeOutCubic(sw.life / sw.maxLife));
    }

    for (const s of this.brokenStumps) {
      if (s.z > 0 || Math.abs(s.vz) > 8) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vz -= 430 * dt;
        s.z += s.vz * dt;
        s.angle += s.vAngle * dt;
        if (s.z <= 0) {
          s.z = 0;
          s.vz *= -0.4;
          s.vx *= 0.62;
          s.vy *= 0.62;
          s.vAngle *= 0.55;
        }
      }
    }

    if (!this.activePlay) {
      this.bowlerRunOffset = lerp(this.bowlerRunOffset, 0, dt * 4);
      this.bowlerStride = 0;
      this.bowlerArmAngle = lerp(this.bowlerArmAngle, -0.3, dt * 4);
      this.batterSwingAngle = lerp(this.batterSwingAngle, 0, dt * 5);
      this.batterStrideX = lerp(this.batterStrideX, 0, dt * 5);
      this.strikerRunOffset = lerp(this.strikerRunOffset, 0, dt * 4);
      this.nonStrikerOffset = lerp(this.nonStrikerOffset, 0, dt * 4);
      for (const f of this.fielders) {
        f.x = lerp(f.x, f.baseX, dt * 4);
        f.y = lerp(f.y, f.baseY, dt * 4);
        f.diveX = lerp(f.diveX, 0, dt * 4);
        f.diveTilt = lerp(f.diveTilt, 0, dt * 4);
        f.stride = 0;
      }
      return;
    }

    const play = this.activePlay;
    const t = this.elapsedClock - play.startedAt;

    if (t < DELIVERY_END) {
      const p = clamp(t / DELIVERY_END, 0, 1);
      this.bowlerRunOffset = easeOutCubic(p) * 32;
      this.bowlerStride = Math.sin(p * Math.PI * 4) * 6;
      this.bowlerArmAngle = lerp(-2.35, 1.05, p);
      if (p > 0.72) {
        const bp = (p - 0.72) / 0.28;
        this.batterStrideX = bp * 8 * play.fieldDir;
        this.batterSwingAngle = lerp(0, 0.35, bp);
      }

      const bounceFrac = 0.72;
      if (p < bounceFrac) {
        const bp = p / bounceFrac;
        this.ballX = lerp(BOWLER_RELEASE_X, play.bouncePoint.x, bp);
        this.ballY = lerp(PITCH_FAR_Y + 4, play.bouncePoint.y, bp);
        this.ballZ = lerp(22, 0, bp * bp) + Math.sin(bp * Math.PI) * 16;
      } else {
        if (!play.bounceTriggered) {
          play.bounceTriggered = true;
          this.shockwaves.push({
            x: play.bouncePoint.x,
            y: play.bouncePoint.y,
            radius: 3,
            maxRadius: 24,
            life: 0,
            maxLife: 0.45,
            color: "rgba(255,255,255,0.8)",
            lineWidth: 1.8,
          });
        }
        const ap = (p - bounceFrac) / (1 - bounceFrac);
        const targetX =
          play.kind === "WIDE" ? 426 : play.kind === "WICKET_BOWLED" ? STUMP_NEAR_X : BATTER_X + 20;
        const targetY =
          play.kind === "WICKET_BOWLED" ? STUMP_NEAR_Y : BATTER_Y;
        this.ballX = lerp(play.bouncePoint.x, targetX, ap);
        this.ballY = lerp(play.bouncePoint.y, targetY, ap);
        this.ballZ = Math.sin(ap * Math.PI) * 15 + 4;
      }
      play.trail.push({ x: this.ballX, y: this.ballY, z: this.ballZ });
      if (play.trail.length > 14) {
        play.trail.shift();
      }
    } else if (t < SHOT_END) {
      if (!play.impactTriggered) {
        play.impactTriggered = true;
        this.onImpactEvent(play);
      }

      const sp = clamp((t - DELIVERY_END) / (SHOT_END - DELIVERY_END), 0, 1);
      this.bowlerStride = 0;

      if (play.kind === "WIDE" || play.kind === "NO_BALL") {
        this.batterSwingAngle = 0;
        this.ballX = lerp(426, play.targetPoint.x, easeOutCubic(sp));
        this.ballY = lerp(BATTER_Y, play.targetPoint.y, easeOutCubic(sp));
        this.ballZ = lerp(12, 7, sp);
      } else if (play.kind === "WICKET_BOWLED") {
        this.batterSwingAngle = lerp(0.35, -1.25, easeOutCubic(sp));
        this.ballX = STUMP_NEAR_X + sp * 32 * play.fieldDir;
        this.ballY = STUMP_NEAR_Y + sp * 30;
        this.ballZ = Math.max(0, 10 - sp * 12);
      } else if (play.kind === "WICKET_CAUGHT") {
        this.batterSwingAngle = lerp(0.35, -0.95, easeOutCubic(sp));
        this.ballX = lerp(BATTER_X + 18, KEEPER_X + 14, easeOutCubic(sp));
        this.ballY = lerp(BATTER_Y, KEEPER_Y - 12, easeOutCubic(sp));
        this.ballZ = 14 + Math.sin(sp * Math.PI) * 14;
        this.keeperDiveX = easeOutCubic(sp) * 20;
      } else if (play.kind === "SIX") {
        this.batterSwingAngle = lerp(0.45, -2.25, easeOutCubic(Math.min(1, sp * 1.35)));
        const eased = easeInOutQuad(sp);
        this.ballX = lerp(BATTER_X + 20, play.targetPoint.x, eased);
        this.ballY = lerp(BATTER_Y, play.targetPoint.y, eased);
        this.ballZ = Math.sin(sp * Math.PI) * 172;
        if (Math.random() < 0.7 && !this.reducedMotion) {
          this.particles.push({
            x: this.ballX,
            y: this.ballY,
            z: this.ballZ,
            vx: (Math.random() - 0.5) * 18,
            vy: (Math.random() - 0.5) * 10,
            vz: -10 - Math.random() * 20,
            life: 0,
            maxLife: 0.45,
            size: 2,
            color: sp > 0.5 ? "#FEF08A" : "#F59E0B",
            gravity: 40,
            glow: true,
          });
        }
        for (const fIdx of play.chasingIndices) {
          const f = this.fielders[fIdx];
          if (f) {
            f.x = lerp(f.x, play.targetPoint.x * 0.75 + f.baseX * 0.25, dt * 2.5);
            f.y = lerp(f.y, Math.max(150, play.targetPoint.y * 0.65 + f.baseY * 0.35), dt * 2.5);
            f.stride = Math.sin(this.elapsedClock * 16) * 4;
          }
        }
      } else if (play.kind === "FOUR") {
        this.batterSwingAngle = lerp(0.35, -1.7, easeOutCubic(Math.min(1, sp * 1.55)));
        const eased = easeOutCubic(sp);
        this.ballX = lerp(BATTER_X + 20, play.targetPoint.x, eased);
        this.ballY = lerp(BATTER_Y, play.targetPoint.y, eased);
        this.ballZ = Math.abs(Math.sin(sp * Math.PI * 3)) * (1 - sp) * 8;
        if (Math.random() < 0.58 && !this.reducedMotion) {
          this.particles.push({
            x: this.ballX,
            y: this.ballY,
            z: 2,
            vx: (Math.random() - 0.5) * 34,
            vy: (Math.random() - 0.5) * 18,
            vz: 24 + Math.random() * 35,
            life: 0,
            maxLife: 0.36,
            size: 1.7,
            color: "#FDE047",
            gravity: 160,
            glow: true,
          });
        }
        play.chasingIndices.forEach((fIdx, rank) => {
          const f = this.fielders[fIdx];
          if (f) {
            const sprint = rank === 0 ? 5.6 : 3.2;
            f.x = lerp(f.x, play.targetPoint.x * 0.88 + f.baseX * 0.12, dt * sprint);
            f.y = lerp(f.y, play.targetPoint.y * 0.88 + f.baseY * 0.12, dt * sprint);
            f.stride = Math.sin(this.elapsedClock * 20) * 5;
            if (rank === 0 && sp > 0.62) {
              f.diveTilt = Math.sign(play.targetPoint.x - f.x || 1) * 0.9;
              f.diveX = Math.sign(play.targetPoint.x - f.x || 1) * 12;
            }
          }
        });
      } else {
        const swingTarget = play.kind === "DOT" ? -0.35 : -1.1;
        this.batterSwingAngle = lerp(0.3, swingTarget, easeOutCubic(Math.min(1, sp * 1.5)));
        const eased = easeOutCubic(sp);
        this.ballX = lerp(BATTER_X + 20, play.targetPoint.x, eased);
        this.ballY = lerp(BATTER_Y, play.targetPoint.y, eased);
        this.ballZ = Math.sin(sp * Math.PI) * (play.kind === "DOT" ? 5 : 18);
        play.chasingIndices.forEach((fIdx, rank) => {
          const f = this.fielders[fIdx];
          if (f) {
            f.x = lerp(f.x, play.targetPoint.x, dt * (rank === 0 ? 6.2 : 3.0));
            f.y = lerp(f.y, play.targetPoint.y, dt * (rank === 0 ? 6.2 : 3.0));
            f.stride = Math.sin(this.elapsedClock * 18) * 5;
          }
        });
        if (play.kind === "SINGLE" || play.kind === "DOUBLE" || play.kind === "TRIPLE") {
          const runs = play.kind === "SINGLE" ? 1 : play.kind === "DOUBLE" ? 2 : 3;
          const leg = sp * runs;
          const cycle = Math.floor(leg) % 2 === 0 ? leg % 1 : 1 - (leg % 1);
          this.strikerRunOffset = cycle * 112;
          this.nonStrikerOffset = cycle * 112;
        }
      }

      if (t >= DELIVERY_END + 0.4 && !play.lowerThirdSent) {
        play.lowerThirdSent = true;
        const banner = buildBannerPayload(play, this.battingTeam, this.allBalls);
        if (banner) {
          this.scheduleLowerThird(banner, 1850);
        }
      }

      play.trail.push({ x: this.ballX, y: this.ballY, z: this.ballZ });
      if (play.trail.length > (play.kind === "SIX" ? 24 : 18)) {
        play.trail.shift();
      }
    } else if (t < PLAY_DURATION) {
      if (!play.ropeHitTriggered) {
        play.ropeHitTriggered = true;
        if (play.kind === "FOUR") {
          this.shockwaves.push({
            x: play.targetPoint.x,
            y: play.targetPoint.y,
            radius: 10,
            maxRadius: 96,
            life: 0,
            maxLife: 0.72,
            color: "#FBBF24",
            lineWidth: 3.6,
          });
          this.spawnBurst(
            play.targetPoint.x,
            play.targetPoint.y,
            4,
            22,
            ["#FEF08A", "#FBBF24", "#F59E0B"],
            125,
            85,
            0.72,
            true,
          );
          this.ledMode = "gold";
          this.ledPulseAngle = play.impactAngle;
          this.ledModeUntil = this.elapsedClock + 1.85;
          this.crowdMood = "wave";
          this.crowdTeamBias = "both";
          this.waveOriginAngle = play.impactAngle;
          this.waveStart = this.elapsedClock;
          this.crowdMoodUntil = this.elapsedClock + 2.2;
        } else if (play.kind === "SIX") {
          this.spawnBurst(
            play.targetPoint.x,
            play.targetPoint.y,
            24,
            28,
            ["#FEF08A", "#FBBF24", "#F97316"],
            150,
            115,
            0.92,
            true,
          );
          this.spawnPyroFountains();
          this.ledMode = "gold";
          this.ledModeUntil = this.elapsedClock + 2.2;
          this.crowdMood = "erupt";
          this.crowdTeamBias = "both";
          this.crowdMoodUntil = this.elapsedClock + 2.3;
          this.floodlightBoost = 1;
          this.shakeIntensity = this.reducedMotion ? 0 : 3.2;
        } else if (
          play.kind === "SINGLE" ||
          play.kind === "DOUBLE" ||
          play.kind === "TRIPLE"
        ) {
          this.throwBallActive = true;
          this.throwStart = { x: play.targetPoint.x, y: play.targetPoint.y };
          this.throwProgress = 0;
          this.crowdMood = "wave";
          this.crowdTeamBias = "both";
          this.waveOriginAngle = play.impactAngle;
          this.waveStart = this.elapsedClock;
          this.crowdMoodUntil = this.elapsedClock + 1.2;
        }
      }

      if (!play.lowerThirdSent) {
        play.lowerThirdSent = true;
        const banner = buildBannerPayload(play, this.battingTeam, this.allBalls);
        if (banner) {
          this.scheduleLowerThird(banner, 1850);
        }
      }

      if (this.throwBallActive) {
        this.throwProgress = Math.min(1, this.throwProgress + dt * 2.2);
        this.ballX = lerp(this.throwStart.x, KEEPER_X, this.throwProgress);
        this.ballY = lerp(this.throwStart.y, KEEPER_Y - 12, this.throwProgress);
        this.ballZ = Math.sin(this.throwProgress * Math.PI) * 38;
        if (this.throwProgress >= 1) {
          this.throwBallActive = false;
          this.ballVisible = false;
        }
      }
      if ((play.kind === "FOUR" || play.kind === "SIX") && play.trail.length > 0 && Math.random() < 0.45) {
        play.trail.shift();
      }
      this.strikerRunOffset = lerp(this.strikerRunOffset, 0, dt * 4);
      this.nonStrikerOffset = lerp(this.nonStrikerOffset, 0, dt * 4);
      for (const f of this.fielders) {
        f.stride = 0;
      }
    } else {
      this.activePlay = null;
      this.ballVisible = false;
    }
  }

  private onImpactEvent(play: ActivePlay): void {
    if (play.kind === "WICKET_BOWLED") {
      this.shatterStumps();
      this.spawnBurst(
        STUMP_NEAR_X,
        STUMP_NEAR_Y,
        12,
        26,
        ["#FF3B4E", "#FF7585", "#FDE047"],
        160,
        130,
        0.78,
        true,
      );
      this.shockwaves.push({
        x: STUMP_NEAR_X,
        y: STUMP_NEAR_Y,
        radius: 6,
        maxRadius: 76,
        life: 0,
        maxLife: 0.65,
        color: "#FF2E4C",
        lineWidth: 3.2,
      });
      this.ledMode = "crimson";
      this.ledModeUntil = this.elapsedClock + 2.3;
      this.stadiumDim = 0.4;
      this.crowdMood = "erupt";
      this.crowdTeamBias = "bowling";
      this.crowdMoodUntil = this.elapsedClock + 2.4;
      this.bowlerCelebrateUntil = this.elapsedClock + 2.1;
      this.shakeIntensity = this.reducedMotion ? 0 : 3.2;
    } else if (play.kind === "WICKET_CAUGHT") {
      this.shockwaves.push({
        x: KEEPER_X + 14,
        y: KEEPER_Y - 12,
        radius: 6,
        maxRadius: 62,
        life: 0,
        maxLife: 0.6,
        color: "#FF2E4C",
        lineWidth: 3.2,
      });
      this.spawnBurst(
        KEEPER_X + 14,
        KEEPER_Y - 12,
        14,
        18,
        ["#FF3B4E", "#FF7585"],
        120,
        92,
        0.65,
        true,
      );
      this.ledMode = "crimson";
      this.ledModeUntil = this.elapsedClock + 2.3;
      this.stadiumDim = 0.36;
      this.crowdMood = "erupt";
      this.crowdTeamBias = "bowling";
      this.crowdMoodUntil = this.elapsedClock + 2.4;
      this.bowlerCelebrateUntil = this.elapsedClock + 2.1;
      this.shakeIntensity = this.reducedMotion ? 0 : 2.6;
    } else if (play.kind === "WIDE") {
      this.extraHighlight = "wide";
      this.extraHighlightUntil = this.elapsedClock + 1.8;
    } else if (play.kind === "NO_BALL") {
      this.extraHighlight = "noball";
      this.extraHighlightUntil = this.elapsedClock + 1.8;
    }
  }

  private renderFrame(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = "#060B12";
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    const scale = Math.max(this.cssW / LOGICAL_W, this.cssH / LOGICAL_H);
    const offsetX = (this.cssW - LOGICAL_W * scale) / 2;
    const offsetY = (this.cssH - LOGICAL_H * scale) / 2;

    const shakeX =
      this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY =
      this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    ctx.translate(offsetX + shakeX, offsetY + shakeY);
    ctx.scale(scale, scale);

    this.drawSkyAndTiers(ctx);
    this.drawCrowd(ctx);
    this.drawFloodlightBeams(ctx);
    this.drawOutfieldAndPitch(ctx);
    this.drawLedRibbon(ctx);
    this.drawFielders(ctx);
    this.drawFarStumpsAndBowler(ctx);
    this.drawNonStriker(ctx);
    this.drawBallTrail(ctx);
    this.drawNearStumps(ctx);
    this.drawStrikerAndKeeper(ctx);
    this.drawBall(ctx);
    this.drawShockwaves(ctx);
    this.drawParticles(ctx);

    if (this.stadiumDim > 0.01) {
      const dimGrad = ctx.createRadialGradient(
        STUMP_NEAR_X,
        320,
        45,
        STUMP_NEAR_X,
        305,
        440,
      );
      dimGrad.addColorStop(0, "rgba(0,0,0,0)");
      dimGrad.addColorStop(1, `rgba(6,8,14,${this.stadiumDim.toFixed(3)})`);
      ctx.fillStyle = dimGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    ctx.restore();
  }

  private drawSkyAndTiers(ctx: CanvasRenderingContext2D): void {
    const sky = ctx.createLinearGradient(0, 0, 0, 260);
    sky.addColorStop(0, "#050911");
    sky.addColorStop(0.58, "#0A1422");
    sky.addColorStop(1, "#0B1F16");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(OVAL_CX, 276, 526, 264, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(LOGICAL_W, 330);
    ctx.lineTo(0, 330);
    ctx.closePath();
    ctx.fillStyle = "#090E16";
    ctx.fill();

    ctx.strokeStyle = "rgba(255,246,214,0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(OVAL_CX, 278, 508, 250, 0, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();

    ctx.strokeStyle = "rgba(148,163,184,0.13)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(OVAL_CX, 294, 476, 226, 0, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(OVAL_CX, 306, 446, 206, 0, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();

    const towers: readonly Vec2[] = [
      { x: 112, y: 24 },
      { x: 848, y: 24 },
      { x: 256, y: 10 },
      { x: 704, y: 10 },
    ];
    for (const tower of towers) {
      ctx.fillStyle = "rgba(255,249,224,0.95)";
      ctx.fillRect(tower.x - 18, tower.y, 36, 8);
      ctx.fillStyle = "rgba(255,240,180,0.32)";
      ctx.beginPath();
      ctx.arc(tower.x, tower.y + 4, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCrowd(ctx: CanvasRenderingContext2D): void {
    const t = this.elapsedClock;
    for (const s of this.crowd) {
      let lift = Math.sin(t * s.freq + s.phase) * (this.reducedMotion ? 0 : 1.4);
      let armsUp = false;

      if (!this.reducedMotion && this.crowdMood === "wave") {
        const rawDiff = Math.abs(s.angle - this.waveOriginAngle);
        const diff = Math.min(rawDiff, Math.PI * 2 - rawDiff);
        const waveFront = (t - this.waveStart) * 2.2;
        const delta = Math.abs(diff - waveFront);
        if (delta < 0.42) {
          lift = -10.5 * (1 - delta / 0.42);
          armsUp = true;
        }
      } else if (!this.reducedMotion && this.crowdMood === "erupt") {
        const cheer = this.crowdTeamBias === "both" || s.isTeamB;
        if (cheer) {
          lift = -Math.abs(Math.sin(t * (s.freq * 2.9) + s.phase)) * 10.5;
          armsUp = true;
        }
      }

      const x = s.x;
      const y = s.y + lift;

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y - 5.2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - 3.4, y - 2.4, 6.8, 6.2, 2);
      ctx.fill();

      if (armsUp) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 3, y - 1);
        ctx.lineTo(x - 6, y - 8.5);
        ctx.moveTo(x + 3, y - 1);
        ctx.lineTo(x + 6, y - 8.5);
        ctx.stroke();
      }

      if (s.hasFlag) {
        const waveTilt = armsUp
          ? Math.sin(t * 14 + s.phase) * 5
          : Math.sin(t * 3 + s.phase) * 1.5;
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 4.5, y - 2);
        ctx.lineTo(x + 4.5 + waveTilt * 0.4, y - 15);
        ctx.stroke();
        ctx.fillStyle = s.flagColor;
        ctx.beginPath();
        ctx.moveTo(x + 4.5 + waveTilt * 0.4, y - 15);
        ctx.lineTo(x + 14.5 + waveTilt, y - 12.5);
        ctx.lineTo(x + 4.5 + waveTilt * 0.4, y - 9);
        ctx.closePath();
        ctx.fill();
      }

      if (!this.reducedMotion && s.flashSeed > 0.94) {
        const pulse = Math.sin(t * 7 + s.phase * 5);
        if (pulse > 0.88) {
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.beginPath();
          ctx.arc(x, y - 2, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private drawFloodlightBeams(ctx: CanvasRenderingContext2D): void {
    const boost = this.floodlightBoost * 0.16;
    const leftGrad = ctx.createRadialGradient(112, 26, 12, 260, 220, 450);
    leftGrad.addColorStop(0, `rgba(255,248,220,${(0.22 + boost).toFixed(3)})`);
    leftGrad.addColorStop(0.5, `rgba(255,244,200,${(0.055 + boost * 0.45).toFixed(3)})`);
    leftGrad.addColorStop(1, "rgba(255,244,200,0)");
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    const rightGrad = ctx.createRadialGradient(848, 26, 12, 700, 220, 450);
    rightGrad.addColorStop(0, `rgba(255,248,220,${(0.2 + boost).toFixed(3)})`);
    rightGrad.addColorStop(0.5, `rgba(255,244,200,${(0.05 + boost * 0.45).toFixed(3)})`);
    rightGrad.addColorStop(1, "rgba(255,244,200,0)");
    ctx.fillStyle = rightGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  }

  private drawOutfieldAndPitch(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(OVAL_CX, OVAL_CY, OVAL_RX + 14, OVAL_RY + 10, 0, 0, Math.PI * 2);
    const turf = ctx.createRadialGradient(OVAL_CX, OVAL_CY, 30, OVAL_CX, OVAL_CY, OVAL_RX + 18);
    turf.addColorStop(0, "#174B2C");
    turf.addColorStop(0.55, "#113A22");
    turf.addColorStop(1, "#0B2415");
    ctx.fillStyle = turf;
    ctx.fill();
    ctx.clip();

    for (let i = 0; i < 16; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = "rgba(20,66,40,0.42)";
        ctx.fillRect(50 + i * 56, 110, 28, 430);
      }
    }

    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.ellipse(OVAL_CX, OVAL_CY, 224, 108, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const pitchGrad = ctx.createLinearGradient(0, PITCH_FAR_Y, 0, PITCH_NEAR_Y + 26);
    pitchGrad.addColorStop(0, "#B8976D");
    pitchGrad.addColorStop(0.5, "#C9A77A");
    pitchGrad.addColorStop(1, "#A6865E");
    ctx.fillStyle = pitchGrad;
    ctx.beginPath();
    ctx.moveTo(454, PITCH_FAR_Y);
    ctx.lineTo(506, PITCH_FAR_Y);
    ctx.lineTo(546, PITCH_NEAR_Y + 18);
    ctx.lineTo(414, PITCH_NEAR_Y + 18);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.88)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(446, PITCH_FAR_Y + 6);
    ctx.lineTo(514, PITCH_FAR_Y + 6);
    ctx.moveTo(440, PITCH_FAR_Y + 26);
    ctx.lineTo(520, PITCH_FAR_Y + 26);
    ctx.moveTo(404, PITCH_NEAR_Y + 6);
    ctx.lineTo(556, PITCH_NEAR_Y + 6);
    ctx.moveTo(396, PITCH_NEAR_Y - 22);
    ctx.lineTo(564, PITCH_NEAR_Y - 22);
    ctx.moveTo(426, PITCH_NEAR_Y - 22);
    ctx.lineTo(426, PITCH_NEAR_Y + 14);
    ctx.moveTo(534, PITCH_NEAR_Y - 22);
    ctx.lineTo(534, PITCH_NEAR_Y + 14);
    ctx.stroke();

    if (this.extraHighlight === "wide") {
      ctx.strokeStyle = "#FBBF24";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(426, PITCH_NEAR_Y - 26);
      ctx.lineTo(426, PITCH_NEAR_Y + 18);
      ctx.stroke();
    } else if (this.extraHighlight === "noball") {
      ctx.strokeStyle = "#FF3B4E";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(440, PITCH_FAR_Y + 26);
      ctx.lineTo(520, PITCH_FAR_Y + 26);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLedRibbon(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    let stroke = "rgba(0,229,153,0.45)";
    let lineW = 3;
    if (this.ledMode === "gold") {
      stroke = "#FBBF24";
      lineW = 5.5;
      ctx.shadowColor = "#F59E0B";
      ctx.shadowBlur = 14;
    } else if (this.ledMode === "crimson") {
      const flash = Math.sin(this.elapsedClock * 18) > 0;
      stroke = flash ? "#FF2E4C" : "#B91C1C";
      lineW = 6;
      ctx.shadowColor = "#FF2E4C";
      ctx.shadowBlur = 16;
    }

    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.ellipse(OVAL_CX, OVAL_CY, OVAL_RX, OVAL_RY, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (this.ledMode === "gold") {
      ctx.strokeStyle = "#FEF08A";
      ctx.lineWidth = 4.2;
      const spread = 0.35 + ((this.elapsedClock * 1.9) % 0.95);
      ctx.beginPath();
      ctx.ellipse(
        OVAL_CX,
        OVAL_CY,
        OVAL_RX,
        OVAL_RY,
        0,
        this.ledPulseAngle - spread,
        this.ledPulseAngle + spread,
      );
      ctx.stroke();
    } else if (this.ledMode === "idle") {
      const markerAngle = this.elapsedClock * 0.45;
      ctx.strokeStyle = "rgba(0,229,153,0.9)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(OVAL_CX, OVAL_CY, OVAL_RX, OVAL_RY, 0, markerAngle, markerAngle + 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(
        OVAL_CX,
        OVAL_CY,
        OVAL_RX,
        OVAL_RY,
        0,
        markerAngle + Math.PI,
        markerAngle + Math.PI + 0.3,
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlayerFigure(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    jersey: string,
    accent: string,
    options?: {
      armAngle?: number;
      batAngle?: number;
      celebrate?: boolean;
      hasHelmet?: boolean;
      stride?: number;
      diveTilt?: number;
      keeperGloves?: boolean;
    },
  ): void {
    const stride = options?.stride ?? 0;
    ctx.save();
    ctx.translate(x, y);
    if (options?.diveTilt) {
      ctx.rotate(options.diveTilt);
    }
    ctx.scale(scale, scale);

    ctx.fillStyle = "rgba(0,0,0,0.44)";
    ctx.beginPath();
    ctx.ellipse(3, 15, 11, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3.5, 2);
    ctx.lineTo(-5.5 - stride, 14);
    ctx.moveTo(3.5, 2);
    ctx.lineTo(5.5 + stride, 14);
    ctx.stroke();

    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.roundRect(-7, -14, 14, 17, 4);
    ctx.fill();

    if (options?.celebrate) {
      ctx.strokeStyle = jersey;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.lineTo(-14, -26);
      ctx.moveTo(6, -12);
      ctx.lineTo(14, -26);
      ctx.stroke();
    } else if (options?.armAngle !== undefined) {
      ctx.save();
      ctx.translate(6, -11);
      ctx.rotate(options.armAngle);
      ctx.strokeStyle = jersey;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -14);
      ctx.stroke();
      ctx.restore();
    } else if (options?.keeperGloves) {
      ctx.fillStyle = "#F8FAFC";
      ctx.beginPath();
      ctx.arc(-11, -3, 3.4, 0, Math.PI * 2);
      ctx.arc(11, -3, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (options?.batAngle !== undefined) {
      ctx.save();
      ctx.translate(5, -7);
      ctx.rotate(options.batAngle);
      ctx.strokeStyle = "#E5B976";
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.lineTo(2, 23);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = options?.hasHelmet ? accent : "#D5A684";
    ctx.beginPath();
    ctx.arc(0, -19.5, 5.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawFielders(ctx: CanvasRenderingContext2D): void {
    const jersey = teamPrimary(this.bowlingTeam);
    const accent = teamSecondary(this.bowlingTeam);
    for (const f of this.fielders) {
      this.drawPlayerFigure(ctx, f.x + f.diveX, f.y, 0.72, jersey, accent, {
        stride: f.stride,
        diveTilt: f.diveTilt,
      });
    }
  }

  private drawFarStumpsAndBowler(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(STUMP_FAR_X - 6, STUMP_FAR_Y);
    ctx.lineTo(STUMP_FAR_X - 6, STUMP_FAR_Y - 17);
    ctx.moveTo(STUMP_FAR_X, STUMP_FAR_Y);
    ctx.lineTo(STUMP_FAR_X, STUMP_FAR_Y - 17);
    ctx.moveTo(STUMP_FAR_X + 6, STUMP_FAR_Y);
    ctx.lineTo(STUMP_FAR_X + 6, STUMP_FAR_Y - 17);
    ctx.stroke();
    ctx.restore();

    const celebrate = this.elapsedClock < this.bowlerCelebrateUntil;
    this.drawPlayerFigure(
      ctx,
      BOWLER_RELEASE_X - 10,
      BOWLER_START_Y + this.bowlerRunOffset,
      0.92,
      teamPrimary(this.bowlingTeam),
      teamSecondary(this.bowlingTeam),
      {
        armAngle: this.bowlerArmAngle,
        celebrate,
        stride: this.bowlerStride,
      },
    );
  }

  private drawNonStriker(ctx: CanvasRenderingContext2D): void {
    this.drawPlayerFigure(
      ctx,
      526,
      212 + this.nonStrikerOffset,
      0.86,
      teamPrimary(this.battingTeam),
      teamSecondary(this.battingTeam),
      { hasHelmet: true },
    );
  }

  private drawNearStumps(ctx: CanvasRenderingContext2D): void {
    if (this.brokenStumps.length > 0) {
      for (const s of this.brokenStumps) {
        ctx.save();
        ctx.translate(s.x, s.y - s.z);
        ctx.rotate(s.angle);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.isBail ? 2.8 : 3.2;
        ctx.shadowColor = "#FF2E4C";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(0, -s.length / 2);
        ctx.lineTo(0, s.length / 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    ctx.save();
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(STUMP_NEAR_X - 8, STUMP_NEAR_Y);
    ctx.lineTo(STUMP_NEAR_X - 8, STUMP_NEAR_Y - 24);
    ctx.moveTo(STUMP_NEAR_X, STUMP_NEAR_Y);
    ctx.lineTo(STUMP_NEAR_X, STUMP_NEAR_Y - 24);
    ctx.moveTo(STUMP_NEAR_X + 8, STUMP_NEAR_Y);
    ctx.lineTo(STUMP_NEAR_X + 8, STUMP_NEAR_Y - 24);
    ctx.stroke();

    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(STUMP_NEAR_X - 9, STUMP_NEAR_Y - 24.5);
    ctx.lineTo(STUMP_NEAR_X + 9, STUMP_NEAR_Y - 24.5);
    ctx.stroke();
    ctx.restore();
  }

  private drawStrikerAndKeeper(ctx: CanvasRenderingContext2D): void {
    this.drawPlayerFigure(
      ctx,
      BATTER_X + this.batterStrideX,
      BATTER_Y - this.strikerRunOffset,
      1.1,
      teamPrimary(this.battingTeam),
      teamSecondary(this.battingTeam),
      { batAngle: this.batterSwingAngle, hasHelmet: true },
    );

    this.drawPlayerFigure(
      ctx,
      KEEPER_X + this.keeperDiveX,
      KEEPER_Y,
      0.92,
      teamPrimary(this.bowlingTeam),
      teamSecondary(this.bowlingTeam),
      { keeperGloves: true },
    );
  }

  private drawBallTrail(ctx: CanvasRenderingContext2D): void {
    if (!this.activePlay || this.activePlay.trail.length < 2) {
      return;
    }
    const kind = this.activePlay.kind;
    const isGold = kind === "FOUR" || kind === "SIX";
    const isRed = kind === "WICKET_BOWLED" || kind === "WICKET_CAUGHT";
    ctx.save();
    for (let i = 1; i < this.activePlay.trail.length; i += 1) {
      const prev = this.activePlay.trail[i - 1]!;
      const curr = this.activePlay.trail[i]!;
      const alpha = (i / this.activePlay.trail.length) * (isGold || isRed ? 0.94 : 0.48);
      ctx.strokeStyle = isRed
        ? `rgba(255,59,78,${alpha.toFixed(3)})`
        : isGold
          ? `rgba(253,224,71,${alpha.toFixed(3)})`
          : `rgba(248,250,252,${alpha.toFixed(3)})`;
      ctx.lineWidth = (i / this.activePlay.trail.length) * (kind === "SIX" ? 6.8 : 4.6);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y - prev.z);
      ctx.lineTo(curr.x, curr.y - curr.z);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D): void {
    if (!this.ballVisible) {
      return;
    }
    const shadowScale = clamp(1 - this.ballZ / 220, 0.35, 1);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${(0.48 * shadowScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(this.ballX, this.ballY + 2, 5.2 * shadowScale, 2.6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    const radius = 4.6 + (this.ballZ / 172) * 3;
    if (this.ballColor !== "#F8FAFC") {
      ctx.shadowColor = this.ballColor;
      ctx.shadowBlur = 12;
    }
    ctx.fillStyle = this.ballColor;
    ctx.beginPath();
    ctx.arc(this.ballX, this.ballY - this.ballZ, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth;
      ctx.beginPath();
      ctx.ellipse(sw.x, sw.y, sw.radius, sw.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 9;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.z, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

import type { BallRecord } from "@/types/krikbuzz";

export type SpeechPriority = "HIGH" | "NORMAL";

export const FRESHNESS_WINDOW_MS = 4000;
export const HIGH_PRIORITY_LOCK_MS = 3200;

export interface VoiceLike {
  readonly lang: string;
  readonly name: string;
  readonly default?: boolean;
}

export interface SpeechGateState {
  readonly lastSpokenSeq: number;
  readonly highestSeenSeq: number;
  readonly highPriorityUntil: number;
}

export interface SpeechDecision {
  readonly shouldSpeak: boolean;
  readonly priority: SpeechPriority | null;
  readonly targetSeq: number | null;
  readonly nextState: SpeechGateState;
}

export function createInitialSpeechGateState(): SpeechGateState {
  return {
    lastSpokenSeq: 0,
    highestSeenSeq: 0,
    highPriorityUntil: 0,
  };
}

export function getBallPriority(
  ball: Pick<BallRecord, "isWicket" | "runs">,
): SpeechPriority {
  if (ball.isWicket || ball.runs === 6 || ball.runs === 4) {
    return "HIGH";
  }
  return "NORMAL";
}

function isMaleOrNeuralVoice(voice: VoiceLike): boolean {
  const name = voice.name.toLowerCase();
  return (
    name.includes("neural") ||
    name.includes("prabhat") ||
    name.includes("rishi") ||
    /\bmale\b/.test(name) ||
    name.includes("daniel") ||
    name.includes("george") ||
    name.includes("oliver") ||
    name.includes("david") ||
    name.includes("ravi")
  );
}

export function selectCommentaryVoice<T extends VoiceLike>(
  voices: readonly T[],
): T | null {
  if (voices.length === 0) {
    return null;
  }

  const normalizeLang = (lang: string) =>
    lang.trim().toLowerCase().replace("_", "-");

  const enInPreferred = voices.find(
    (voice) => normalizeLang(voice.lang) === "en-in" && isMaleOrNeuralVoice(voice),
  );
  if (enInPreferred) {
    return enInPreferred;
  }

  const enGbMale = voices.find(
    (voice) => normalizeLang(voice.lang) === "en-gb" && isMaleOrNeuralVoice(voice),
  );
  if (enGbMale) {
    return enGbMale;
  }

  const enInOrGb = voices.find((voice) => {
    const lang = normalizeLang(voice.lang);
    return lang === "en-in" || lang === "en-gb";
  });
  if (enInOrGb) {
    return enInOrGb;
  }

  const anyEn = voices.find((voice) => normalizeLang(voice.lang).startsWith("en-"));
  if (anyEn) {
    return anyEn;
  }

  const defaultVoice = voices.find((voice) => voice.default === true);
  if (defaultVoice) {
    return defaultVoice;
  }

  return null;
}

export function isBallFresh(
  ballTimestamp: string | undefined,
  nowMs: number,
  receiptMs: number,
  maxAgeMs: number = FRESHNESS_WINDOW_MS,
): boolean {
  const parsed = ballTimestamp ? Date.parse(ballTimestamp) : Number.NaN;
  const effectiveTime = Number.isFinite(parsed) ? parsed : receiptMs;
  const age = nowMs - effectiveTime;
  return age <= maxAgeMs && age >= -maxAgeMs;
}

export function evaluateSpeechBatch(
  state: SpeechGateState,
  balls: readonly Pick<
    BallRecord,
    "seq" | "runs" | "isWicket" | "createdAt"
  >[],
  nowMs: number,
  receiptMs: number,
  enabled: boolean,
): SpeechDecision {
  if (balls.length === 0) {
    return {
      shouldSpeak: false,
      priority: null,
      targetSeq: null,
      nextState: state,
    };
  }

  let highestSeenSeq = state.highestSeenSeq;
  for (const ball of balls) {
    if (ball.seq > highestSeenSeq) {
      highestSeenSeq = ball.seq;
    }
  }

  if (!enabled) {
    return {
      shouldSpeak: false,
      priority: null,
      targetSeq: null,
      nextState: {
        ...state,
        highestSeenSeq,
      },
    };
  }

  const qualifying = balls
    .filter(
      (ball) =>
        ball.seq > state.lastSpokenSeq &&
        isBallFresh(ball.createdAt, nowMs, receiptMs),
    )
    .sort((a, b) => b.seq - a.seq);

  const newest = qualifying[0];
  if (!newest) {
    return {
      shouldSpeak: false,
      priority: null,
      targetSeq: null,
      nextState: {
        ...state,
        highestSeenSeq,
      },
    };
  }

  const priority = getBallPriority(newest);

  if (priority === "NORMAL" && nowMs < state.highPriorityUntil) {
    return {
      shouldSpeak: false,
      priority: "NORMAL",
      targetSeq: null,
      nextState: {
        ...state,
        highestSeenSeq,
        lastSpokenSeq: Math.max(state.lastSpokenSeq, newest.seq),
      },
    };
  }

  const nextHighPriorityUntil =
    priority === "HIGH"
      ? nowMs + HIGH_PRIORITY_LOCK_MS
      : state.highPriorityUntil;

  return {
    shouldSpeak: true,
    priority,
    targetSeq: newest.seq,
    nextState: {
      lastSpokenSeq: newest.seq,
      highestSeenSeq,
      highPriorityUntil: nextHighPriorityUntil,
    },
  };
}

export function shouldSpeakCommentary(params: {
  readonly enabled: boolean;
  readonly incomingSeq: number;
  readonly latestBallSeq: number;
  readonly lastSpokenSeq: number;
  readonly text: string;
}): boolean {
  if (!params.enabled) {
    return false;
  }
  if (!params.text.trim()) {
    return false;
  }
  if (params.incomingSeq < params.latestBallSeq) {
    return false;
  }
  if (params.incomingSeq <= params.lastSpokenSeq) {
    return false;
  }
  return true;
}

function createPinkNoiseBuffer(
  ctx: AudioContext,
  durationSec: number,
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const output = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
  }

  return buffer;
}

export type SfxCueKind = "WICKET" | "SIX" | "FOUR" | "NONE";

export interface SfxCuePlan {
  readonly kind: SfxCueKind;
  readonly tickFrequencies: readonly number[];
  readonly hasCrowdSwell: boolean;
}

export function getSfxCuePlan(
  ball: Pick<BallRecord, "isWicket" | "runs">,
): SfxCuePlan {
  if (ball.isWicket) {
    return {
      kind: "WICKET",
      tickFrequencies: [1108, 740],
      hasCrowdSwell: true,
    };
  }
  if (ball.runs === 6) {
    return {
      kind: "SIX",
      tickFrequencies: [784, 1046, 1568],
      hasCrowdSwell: true,
    };
  }
  if (ball.runs === 4) {
    return {
      kind: "FOUR",
      tickFrequencies: [880, 1175],
      hasCrowdSwell: true,
    };
  }
  return {
    kind: "NONE",
    tickFrequencies: [],
    hasCrowdSwell: false,
  };
}

export class StadiumSfxEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeCrowdSource: AudioBufferSourceNode | null = null;
  private activeCrowdGain: GainNode | null = null;
  private readonly masterLevel = 0.22;

  unlock(): AudioContext | null {
    if (typeof window === "undefined") {
      return null;
    }
    const audioWindow = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
    if (!Ctor) {
      return null;
    }

    if (!this.context) {
      this.context = new Ctor();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.masterLevel;
      this.masterGain.connect(this.context.destination);
    } else if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.context.currentTime);
      this.masterGain.gain.setValueAtTime(
        this.masterLevel,
        this.context.currentTime,
      );
    }

    if (this.context.state === "suspended") {
      void this.context.resume().catch(() => undefined);
    }
    return this.context;
  }

  playForBall(ball: Pick<BallRecord, "isWicket" | "runs">): void {
    const ctx = this.context;
    if (!ctx || ctx.state !== "running") {
      return;
    }
    const plan = getSfxCuePlan(ball);
    if (plan.kind === "WICKET") {
      this.playWicketRattleAndGasp();
      return;
    }
    if (plan.kind === "SIX") {
      this.playSixSting();
      return;
    }
    if (plan.kind === "FOUR") {
      this.playFourSting();
    }
  }

  playEnableConfirmation(): void {
    const ctx = this.context;
    if (!ctx) {
      return;
    }
    const trigger = () => {
      if (this.context?.state !== "running") {
        return;
      }
      this.playToneTick(720, 0, 0.065, 0.2, "triangle");
      this.playToneTick(960, 0.075, 0.09, 0.24, "triangle");
    };
    if (ctx.state === "running") {
      trigger();
      return;
    }
    void ctx
      .resume()
      .then(trigger)
      .catch(() => undefined);
  }

  private playToneTick(
    freq: number,
    offsetSec: number,
    durationSec: number,
    peakGain: number,
    wave: OscillatorType = "triangle",
    endFreq?: number,
  ): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output || ctx.state !== "running") {
      return;
    }
    const start = ctx.currentTime + offsetSec;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + durationSec);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

    osc.connect(gain);
    gain.connect(output);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + durationSec + 0.01);
  }

  private playFourSting(): void {
    this.playBatCrackAndSwell(0.88);
    this.playToneTick(880, 0.055, 0.08, 0.34, "triangle");
    this.playToneTick(1175, 0.135, 0.14, 0.38, "sine");
  }

  private playSixSting(): void {
    this.playToneTick(195, 0, 0.15, 0.48, "triangle", 88);
    this.playBatCrackAndSwell(1.05);
    this.playToneTick(784, 0.06, 0.075, 0.32, "triangle");
    this.playToneTick(1046, 0.135, 0.085, 0.36, "triangle");
    this.playToneTick(1568, 0.225, 0.24, 0.42, "sine");
  }

  private stopActiveCrowdSwell(): void {
    if (this.activeCrowdSource) {
      try {
        this.activeCrowdSource.stop();
      } catch {
        return;
      }
      this.activeCrowdSource.disconnect();
      this.activeCrowdSource = null;
    }
    if (this.activeCrowdGain) {
      this.activeCrowdGain.disconnect();
      this.activeCrowdGain = null;
    }
  }

  private playCrowdSwell(durationSec: number, peakGain: number, attackSec: number): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output || ctx.state !== "running") {
      return;
    }

    this.stopActiveCrowdSwell();

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = createPinkNoiseBuffer(ctx, durationSec);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(920, now);
    filter.Q.setValueAtTime(0.65, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(output);

    this.activeCrowdSource = source;
    this.activeCrowdGain = gain;

    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      if (this.activeCrowdSource === source) {
        this.activeCrowdSource = null;
        this.activeCrowdGain = null;
      }
    };

    source.start(now);
    source.stop(now + durationSec);
  }

  playBatCrackAndSwell(intensity = 1): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output || ctx.state !== "running") {
      return;
    }

    const now = ctx.currentTime;
    const crackDuration = 0.042;
    const sampleCount = Math.floor(ctx.sampleRate * crackDuration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const crack = ctx.createBufferSource();
    crack.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2200, now);
    filter.Q.setValueAtTime(1.9, now);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, now);
    crackGain.gain.linearRampToValueAtTime(0.95 * intensity, now + 0.003);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + crackDuration);

    crack.connect(filter);
    filter.connect(crackGain);
    crackGain.connect(output);

    crack.onended = () => {
      crack.disconnect();
      filter.disconnect();
      crackGain.disconnect();
    };
    crack.start(now);
    crack.stop(now + crackDuration);

    this.playCrowdSwell(1.3, 0.22 * intensity, 0.35);
  }

  playWicketRattleAndGasp(): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output || ctx.state !== "running") {
      return;
    }

    const baseTime = ctx.currentTime;
    const clicks = [
      { offset: 0, freq: 3200, gain: 0.94 },
      { offset: 0.052, freq: 4200, gain: 0.82 },
      { offset: 0.112, freq: 2650, gain: 0.68 },
    ];

    for (const click of clicks) {
      const start = baseTime + click.offset;
      const duration = 0.036;
      const sampleCount = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(click.freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(click.gain, start + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(output);

      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      source.start(start);
      source.stop(start + duration);
    }

    this.playToneTick(1108, 0.04, 0.075, 0.36, "square");
    this.playToneTick(740, 0.13, 0.14, 0.38, "triangle");
    this.playToneTick(210, 0.09, 0.32, 0.34, "sawtooth", 82);
    this.playCrowdSwell(0.9, 0.22, 0.18);
  }

  silence(): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output) {
      this.stopActiveCrowdSwell();
      return;
    }

    const now = ctx.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(output.gain.value, now);
    output.gain.linearRampToValueAtTime(0.0001, now + 0.05);

    setTimeout(() => {
      this.stopActiveCrowdSwell();
    }, 60);
  }

  dispose(): void {
    this.stopActiveCrowdSwell();
    if (this.masterGain) {
      this.masterGain.disconnect();
      this.masterGain = null;
    }
    if (this.context) {
      void this.context.close().catch(() => undefined);
      this.context = null;
    }
  }
}

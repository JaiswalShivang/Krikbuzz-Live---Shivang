import type { BallRecord } from "@/types/krikbuzz";

export interface VoiceLike {
  readonly lang: string;
  readonly name: string;
}

export function selectCommentaryVoice<T extends VoiceLike>(
  voices: readonly T[],
): T | null {
  if (voices.length === 0) {
    return null;
  }

  const normalized = (lang: string) => lang.trim().toLowerCase().replace("_", "-");

  const enIn = voices.find((voice) => normalized(voice.lang) === "en-in");
  if (enIn) {
    return enIn;
  }

  const enGb = voices.find((voice) => normalized(voice.lang) === "en-gb");
  if (enGb) {
    return enGb;
  }

  const anyEn = voices.find((voice) => normalized(voice.lang).startsWith("en-"));
  if (anyEn) {
    return anyEn;
  }

  return null;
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

export class StadiumSfxEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly masterLevel = 0.2;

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
    }

    if (this.context.state === "suspended") {
      void this.context.resume().catch(() => undefined);
    }
    return this.context;
  }

  playForBall(ball: Pick<BallRecord, "isWicket" | "runs">): void {
    if (ball.isWicket) {
      this.playWicketRattle();
      return;
    }
    if (ball.runs === 4 || ball.runs === 6) {
      this.playBatStrike(ball.runs === 6 ? 1 : 0.85);
    }
  }

  playBatStrike(intensity = 1): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output || ctx.state !== "running") {
      return;
    }

    const now = ctx.currentTime;
    const duration = 0.13;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channelData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      channelData[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2350, now);
    filter.Q.setValueAtTime(1.8, now);

    const strikeGain = ctx.createGain();
    strikeGain.gain.setValueAtTime(0.001, now);
    strikeGain.gain.linearRampToValueAtTime(0.9 * intensity, now + 0.004);
    strikeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(strikeGain);
    strikeGain.connect(output);

    noise.onended = () => {
      noise.disconnect();
      filter.disconnect();
      strikeGain.disconnect();
    };
    noise.start(now);
    noise.stop(now + duration);

    const thump = ctx.createOscillator();
    thump.type = "triangle";
    thump.frequency.setValueAtTime(145, now);
    thump.frequency.exponentialRampToValueAtTime(62, now + 0.09);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    thump.connect(thumpGain);
    thumpGain.connect(output);

    thump.onended = () => {
      thump.disconnect();
      thumpGain.disconnect();
    };
    thump.start(now);
    thump.stop(now + 0.1);
  }

  playWicketRattle(): void {
    const ctx = this.context;
    const output = this.masterGain;
    if (!ctx || !output || ctx.state !== "running") {
      return;
    }

    const baseTime = ctx.currentTime;
    const clickSpecs = [
      { offset: 0, freq: 3400, gain: 0.9 },
      { offset: 0.045, freq: 4200, gain: 0.72 },
      { offset: 0.095, freq: 2850, gain: 0.55 },
    ];

    for (const spec of clickSpecs) {
      const start = baseTime + spec.offset;
      const duration = 0.032;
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
      filter.frequency.setValueAtTime(spec.freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(spec.gain, start + 0.002);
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
  }

  dispose(): void {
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

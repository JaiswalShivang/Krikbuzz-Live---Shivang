export function playIntroSting(): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    return () => {};
  }

  let ctx: AudioContext | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const dispose = () => {
    if (closed) {
      return;
    }
    closed = true;
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
    ctx = null;
  };

  try {
    ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const t0 = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.9, t0);
    master.connect(ctx.destination);

    const humOsc = ctx.createOscillator();
    const humFilter = ctx.createBiquadFilter();
    const humGain = ctx.createGain();
    humOsc.type = "sawtooth";
    humOsc.frequency.setValueAtTime(55, t0);
    humOsc.frequency.exponentialRampToValueAtTime(118, t0 + 0.36);
    humFilter.type = "lowpass";
    humFilter.frequency.setValueAtTime(180, t0);
    humFilter.frequency.exponentialRampToValueAtTime(520, t0 + 0.36);
    humGain.gain.setValueAtTime(0.001, t0);
    humGain.gain.linearRampToValueAtTime(0.055, t0 + 0.08);
    humGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.48);
    humOsc.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(master);
    humOsc.start(t0);
    humOsc.stop(t0 + 0.5);

    const towerDelays = [0.04, 0.11, 0.18, 0.25];
    for (let i = 0; i < towerDelays.length; i += 1) {
      const clickAt = t0 + towerDelays[i]!;
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = "triangle";
      clickOsc.frequency.setValueAtTime(920 + i * 190, clickAt);
      clickOsc.frequency.exponentialRampToValueAtTime(340, clickAt + 0.04);
      clickGain.gain.setValueAtTime(0.001, clickAt);
      clickGain.gain.linearRampToValueAtTime(0.075, clickAt + 0.006);
      clickGain.gain.exponentialRampToValueAtTime(0.001, clickAt + 0.05);
      clickOsc.connect(clickGain);
      clickGain.connect(master);
      clickOsc.start(clickAt);
      clickOsc.stop(clickAt + 0.06);
    }

    const impactAt = t0 + 0.75;
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(95, impactAt);
    subOsc.frequency.exponentialRampToValueAtTime(42, impactAt + 0.42);
    subGain.gain.setValueAtTime(0.001, impactAt);
    subGain.gain.linearRampToValueAtTime(0.18, impactAt + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.56);
    subOsc.connect(subGain);
    subGain.connect(master);
    subOsc.start(impactAt);
    subOsc.stop(impactAt + 0.6);

    const noiseBuffer = ctx.createBuffer(
      1,
      Math.floor(ctx.sampleRate * 0.25),
      ctx.sampleRate,
    );
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.06));
    }
    const noiseSrc = ctx.createBufferSource();
    const noiseFilter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();
    noiseSrc.buffer = noiseBuffer;
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.setValueAtTime(1600, impactAt);
    noiseFilter.Q.setValueAtTime(1.1, impactAt);
    noiseGain.gain.setValueAtTime(0.08, impactAt);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.22);
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSrc.start(impactAt);

    const chord = [523.25, 783.99, 1174.66];
    for (let i = 0; i < chord.length; i += 1) {
      const freq = chord[i]!;
      const pingOsc = ctx.createOscillator();
      const pingGain = ctx.createGain();
      pingOsc.type = i === 0 ? "sine" : "triangle";
      pingOsc.frequency.setValueAtTime(freq, impactAt);
      pingGain.gain.setValueAtTime(0.001, impactAt);
      pingGain.gain.linearRampToValueAtTime(0.032 / (i + 1), impactAt + 0.015);
      pingGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.68);
      pingOsc.connect(pingGain);
      pingGain.connect(master);
      pingOsc.start(impactAt);
      pingOsc.stop(impactAt + 0.72);
    }

    closeTimer = setTimeout(dispose, 1600);
  } catch {
    dispose();
  }

  return dispose;
}

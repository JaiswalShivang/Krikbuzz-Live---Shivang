"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/config";
import {
  StadiumSfxEngine,
  createInitialSpeechGateState,
  evaluateSpeechBatch,
  getBallPriority,
  selectCommentaryVoice,
  type SpeechGateState,
  type SpeechPriority,
} from "@/lib/commentaryAudio";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord } from "@/types/krikbuzz";

const ENABLE_NORMAL_NEURAL_TTS = false;
const TTS_CLIENT_TIMEOUT_MS = 1800;

export interface CommentaryAudioState {
  readonly enabled: boolean;
  readonly setEnabled: (next: boolean) => void;
  readonly isSpeaking: boolean;
  readonly speakingSeq: number | null;
  readonly audioLevels: readonly number[];
  readonly notifyBall: (ball: BallRecord) => void;
  readonly notifyCommentaryPatch: (seq: number, commentary: string) => void;
  readonly reset: () => void;
}

const IDLE_LEVELS: readonly number[] = [0.22, 0.22, 0.22, 0.22, 0.22];

export function useLiveCommentaryAudio(): CommentaryAudioState {
  const [enabled, setEnabledState] = useState(false);
  const [speakingSeq, setSpeakingSeq] = useState<number | null>(null);
  const [audioLevels, setAudioLevels] = useState<readonly number[]>(IDLE_LEVELS);

  const enabledRef = useRef(false);
  const sfxRef = useRef<StadiumSfxEngine | null>(null);
  const gateRef = useRef<SpeechGateState>(createInitialSpeechGateState());
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const warnedNoVoiceRef = useRef(false);
  const activeAbortRef = useRef<AbortController | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlsRef = useRef<Set<string>>(new Set());
  const lastSfxSeqRef = useRef(0);
  const activePriorityRef = useRef<SpeechPriority | null>(null);
  const activeSpeechSeqRef = useRef<number | null>(null);
  const pendingCommentaryBySeqRef = useRef<Map<number, string>>(new Map());
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const levelRafRef = useRef<number | null>(null);

  const revokeAllObjectUrls = useCallback(() => {
    for (const url of activeObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrlsRef.current.clear();
  }, []);

  const stopPlayback = useCallback(
    (silenceSfx = false) => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }

      if (activeAudioRef.current) {
        const audio = activeAudioRef.current;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        activeAudioRef.current = null;
      }

      revokeAllObjectUrls();

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      if (silenceSfx) {
        sfxRef.current?.silence();
      }

      activePriorityRef.current = null;
      activeSpeechSeqRef.current = null;
      setSpeakingSeq(null);
    },
    [revokeAllObjectUrls],
  );

  const refreshVoice = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    const voices = window.speechSynthesis.getVoices();
    const chosen = selectCommentaryVoice(voices);
    selectedVoiceRef.current = chosen;
    if (voices.length > 0 && !chosen && !warnedNoVoiceRef.current) {
      warnedNoVoiceRef.current = true;
      console.warn(
        "Audio commentary muted: no English speech synthesis voice is available.",
      );
    }
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    refreshVoice();
    const synth = window.speechSynthesis;
    synth.addEventListener("voiceschanged", refreshVoice);
    return () => {
      synth.removeEventListener("voiceschanged", refreshVoice);
    };
  }, [enabled, refreshVoice]);

  useEffect(() => {
    if (speakingSeq === null) {
      if (levelRafRef.current !== null) {
        cancelAnimationFrame(levelRafRef.current);
        levelRafRef.current = null;
      }
      return;
    }

    const bins = new Uint8Array(16);
    const sample = (now: number) => {
      const analyser = analyserNodeRef.current;
      if (analyser && activeAudioRef.current) {
        analyser.getByteFrequencyData(bins);
        const next = [0, 1, 2, 3, 4].map((idx) => {
          const v = (bins[idx + 1] ?? 0) / 255;
          return Math.max(0.22, Math.min(1, v * 1.35));
        });
        setAudioLevels(next);
      } else {
        const next = [0, 1, 2, 3, 4].map((idx) => {
          const wave = Math.abs(Math.sin(now * 0.011 + idx * 1.15));
          return 0.25 + wave * 0.72;
        });
        setAudioLevels(next);
      }
      levelRafRef.current = requestAnimationFrame(sample);
    };
    levelRafRef.current = requestAnimationFrame(sample);

    return () => {
      if (levelRafRef.current !== null) {
        cancelAnimationFrame(levelRafRef.current);
        levelRafRef.current = null;
      }
    };
  }, [speakingSeq]);

  useEffect(() => {
    return () => {
      enabledRef.current = false;
      stopPlayback(true);
      sfxRef.current?.dispose();
      sfxRef.current = null;
      if (analyserCtxRef.current) {
        void analyserCtxRef.current.close().catch(() => {});
        analyserCtxRef.current = null;
        analyserNodeRef.current = null;
      }
    };
  }, [stopPlayback]);

  const speakWithBrowser = useCallback(
    (seq: number, text: string, priority: SpeechPriority) => {
      if (!enabledRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }

      const synth = window.speechSynthesis;
      const voice =
        selectedVoiceRef.current ?? selectCommentaryVoice(synth.getVoices());
      selectedVoiceRef.current = voice;

      if (!voice) {
        if (!warnedNoVoiceRef.current) {
          warnedNoVoiceRef.current = true;
          console.warn(
            "Audio commentary muted: no English speech synthesis voice is available.",
          );
        }
        return;
      }

      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = priority === "HIGH" ? 1.24 : 1.18;
      utterance.pitch = 1.04;

      activePriorityRef.current = priority;
      activeSpeechSeqRef.current = seq;
      setSpeakingSeq(seq);

      utterance.onend = () => {
        if (activeSpeechSeqRef.current === seq) {
          activePriorityRef.current = null;
          activeSpeechSeqRef.current = null;
          setSpeakingSeq(null);
        }
      };

      utterance.onerror = () => {
        if (activeSpeechSeqRef.current === seq) {
          activePriorityRef.current = null;
          activeSpeechSeqRef.current = null;
          setSpeakingSeq(null);
        }
      };

      synth.speak(utterance);
    },
    [],
  );

  const speakWithNeuralOrFallback = useCallback(
    async (seq: number, text: string, priority: SpeechPriority) => {
      if (!enabledRef.current) {
        return;
      }

      const shouldUseNeural =
        priority === "HIGH" || (priority === "NORMAL" && ENABLE_NORMAL_NEURAL_TTS);

      if (!shouldUseNeural) {
        speakWithBrowser(seq, text, priority);
        return;
      }

      const controller = new AbortController();
      activeAbortRef.current = controller;
      const timer = setTimeout(() => controller.abort(), TTS_CLIENT_TIMEOUT_MS);

      try {
        const response = await fetch(`${API_URL}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            excitement: priority === "HIGH" ? "high" : "normal",
          }),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (activeAbortRef.current !== controller || !enabledRef.current) {
          return;
        }
        activeAbortRef.current = null;

        if (!response.ok || response.status === 204) {
          speakWithBrowser(seq, text, priority);
          return;
        }

        const blob = await response.blob();
        if (blob.size === 0 || !enabledRef.current) {
          speakWithBrowser(seq, text, priority);
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        activeObjectUrlsRef.current.add(objectUrl);

        const audio = new Audio(objectUrl);
        activeAudioRef.current = audio;
        try {
          const AudioCtx = window.AudioContext;
          if (AudioCtx) {
            if (!analyserCtxRef.current) {
              analyserCtxRef.current = new AudioCtx();
            }
            const ctx = analyserCtxRef.current;
            if (ctx.state === "suspended") {
              void ctx.resume().catch(() => {});
            }
            const source = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 32;
            source.connect(analyser);
            analyser.connect(ctx.destination);
            analyserNodeRef.current = analyser;
          }
        } catch {
          analyserNodeRef.current = null;
        }
        activePriorityRef.current = priority;
        activeSpeechSeqRef.current = seq;
        setSpeakingSeq(seq);

        const cleanupAudio = () => {
          audio.onended = null;
          audio.onerror = null;
          URL.revokeObjectURL(objectUrl);
          activeObjectUrlsRef.current.delete(objectUrl);
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
          }
          if (activeSpeechSeqRef.current === seq) {
            activePriorityRef.current = null;
            activeSpeechSeqRef.current = null;
            setSpeakingSeq(null);
          }
        };

        audio.onended = cleanupAudio;
        audio.onerror = () => {
          cleanupAudio();
          speakWithBrowser(seq, text, priority);
        };

        await audio.play();
      } catch {
        clearTimeout(timer);
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
        if (enabledRef.current && activeSpeechSeqRef.current === null) {
          speakWithBrowser(seq, text, priority);
        }
      }
    },
    [speakWithBrowser],
  );

  const setEnabled = useCallback(
    (next: boolean) => {
      enabledRef.current = next;
      setEnabledState(next);

      if (next) {
        if (!sfxRef.current) {
          sfxRef.current = new StadiumSfxEngine();
        }
        sfxRef.current.unlock();
        sfxRef.current.playEnableConfirmation();

        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          const warmup = new SpeechSynthesisUtterance("");
          warmup.volume = 0;
          window.speechSynthesis.speak(warmup);
        }

        const currentSeq = useMatchStore.getState().lastSeq;
        gateRef.current = {
          lastSpokenSeq: currentSeq,
          highestSeenSeq: currentSeq,
          highPriorityUntil: 0,
        };
        lastSfxSeqRef.current = currentSeq;
        pendingCommentaryBySeqRef.current.clear();
        refreshVoice();
        return;
      }

      pendingCommentaryBySeqRef.current.clear();
      stopPlayback(true);
    },
    [refreshVoice, stopPlayback],
  );

  const reset = useCallback(() => {
    gateRef.current = createInitialSpeechGateState();
    lastSfxSeqRef.current = 0;
    pendingCommentaryBySeqRef.current.clear();
    stopPlayback(true);
  }, [stopPlayback]);

  const notifyBall = useCallback(
    (ball: BallRecord) => {
      if (!enabledRef.current) {
        return;
      }
      if (ball.seq <= lastSfxSeqRef.current) {
        return;
      }
      lastSfxSeqRef.current = ball.seq;
      sfxRef.current?.playForBall(ball);
    },
    [],
  );

  const notifyCommentaryPatch = useCallback(
    (seq: number, commentary: string) => {
      if (!enabledRef.current) {
        return;
      }
      pendingCommentaryBySeqRef.current.set(seq, commentary);

      const storeState = useMatchStore.getState();
      const targetBall = storeState.balls.find((item) => item.seq === seq);
      const nowMs = Date.now();
      const candidate: Pick<BallRecord, "seq" | "runs" | "isWicket" | "createdAt"> =
        targetBall ?? {
          seq,
          runs: 0,
          isWicket: false,
          createdAt: new Date(nowMs).toISOString(),
        };

      const decision = evaluateSpeechBatch(
        gateRef.current,
        [candidate],
        nowMs,
        nowMs,
        enabledRef.current,
      );
      gateRef.current = decision.nextState;

      if (!decision.shouldSpeak || !decision.priority || decision.targetSeq !== seq) {
        return;
      }

      const text = pendingCommentaryBySeqRef.current.get(seq) ?? commentary;
      pendingCommentaryBySeqRef.current.delete(seq);

      if (decision.priority === "HIGH") {
        stopPlayback(false);
      } else if (activePriorityRef.current === "NORMAL") {
        stopPlayback(false);
      } else if (activePriorityRef.current === "HIGH") {
        return;
      }

      void speakWithNeuralOrFallback(seq, text, decision.priority);
    },
    [speakWithNeuralOrFallback, stopPlayback],
  );

  useEffect(() => {
    let prevLastSeq = useMatchStore.getState().lastSeq;
    const unsubscribe = useMatchStore.subscribe((state) => {
      if (state.lastSeq <= prevLastSeq) {
        prevLastSeq = state.lastSeq;
        return;
      }

      const incomingBalls = state.balls.filter((ball) => ball.seq > prevLastSeq);
      prevLastSeq = state.lastSeq;

      if (!enabledRef.current || incomingBalls.length === 0) {
        return;
      }

      const newest = [...incomingBalls].sort((a, b) => b.seq - a.seq)[0];
      if (!newest) {
        return;
      }

      const priority = getBallPriority(newest);
      if (priority === "HIGH" && activeSpeechSeqRef.current !== null && activeSpeechSeqRef.current < newest.seq) {
        stopPlayback(false);
      }
    });

    return unsubscribe;
  }, [stopPlayback]);

  return {
    enabled,
    setEnabled,
    isSpeaking: speakingSeq !== null,
    speakingSeq,
    audioLevels: speakingSeq === null ? IDLE_LEVELS : audioLevels,
    notifyBall,
    notifyCommentaryPatch,
    reset,
  };
}

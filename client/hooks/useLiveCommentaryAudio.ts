"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  StadiumSfxEngine,
  selectCommentaryVoice,
  shouldSpeakCommentary,
} from "@/lib/commentaryAudio";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord } from "@/types/krikbuzz";

export interface CommentaryAudioState {
  readonly enabled: boolean;
  readonly isSpeaking: boolean;
  readonly speakingSeq: number | null;
  readonly toggle: () => void;
  readonly notifyBall: (ball: BallRecord) => void;
  readonly notifyCommentaryPatch: (seq: number, commentary: string) => void;
  readonly reset: () => void;
}

export function useLiveCommentaryAudio(): CommentaryAudioState {
  const [enabled, setEnabled] = useState(false);
  const [speakingSeq, setSpeakingSeq] = useState<number | null>(null);

  const enabledRef = useRef(false);
  const sfxRef = useRef<StadiumSfxEngine | null>(null);
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const warnedNoVoiceRef = useRef(false);
  const lastSpokenSeqRef = useRef(0);
  const lastSfxSeqRef = useRef(0);

  const cancelSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingSeq(null);
  }, []);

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
    return () => {
      enabledRef.current = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      sfxRef.current?.dispose();
      sfxRef.current = null;
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !enabledRef.current;
    enabledRef.current = next;
    setEnabled(next);

    if (next) {
      if (!sfxRef.current) {
        sfxRef.current = new StadiumSfxEngine();
      }
      sfxRef.current.unlock();
      lastSpokenSeqRef.current = useMatchStore.getState().lastSeq;
      lastSfxSeqRef.current = useMatchStore.getState().lastSeq;
      refreshVoice();
      return;
    }

    cancelSpeech();
  }, [cancelSpeech, refreshVoice]);

  const reset = useCallback(() => {
    lastSpokenSeqRef.current = 0;
    lastSfxSeqRef.current = 0;
    cancelSpeech();
  }, [cancelSpeech]);

  const notifyBall = useCallback((ball: BallRecord) => {
    if (!enabledRef.current) {
      return;
    }
    if (ball.seq <= lastSfxSeqRef.current) {
      return;
    }
    lastSfxSeqRef.current = ball.seq;
    sfxRef.current?.playForBall(ball);
  }, []);

  const notifyCommentaryPatch = useCallback(
    (seq: number, commentary: string) => {
      const latestBallSeq = useMatchStore.getState().lastSeq;
      if (
        !shouldSpeakCommentary({
          enabled: enabledRef.current,
          incomingSeq: seq,
          latestBallSeq,
          lastSpokenSeq: lastSpokenSeqRef.current,
          text: commentary,
        })
      ) {
        return;
      }

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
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

      lastSpokenSeqRef.current = seq;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(commentary);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 1.12;
      utterance.pitch = 1.02;

      utterance.onstart = () => {
        if (enabledRef.current) {
          setSpeakingSeq(seq);
        }
      };
      utterance.onend = () => {
        setSpeakingSeq((current) => (current === seq ? null : current));
      };
      utterance.onerror = () => {
        setSpeakingSeq((current) => (current === seq ? null : current));
      };

      setSpeakingSeq(seq);
      synth.speak(utterance);
    },
    [],
  );

  return {
    enabled,
    isSpeaking: speakingSeq !== null,
    speakingSeq,
    toggle,
    notifyBall,
    notifyCommentaryPatch,
    reset,
  };
}

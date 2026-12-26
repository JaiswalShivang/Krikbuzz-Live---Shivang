"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  StadiumSfxEngine,
  getHapticPatternForBall,
  shouldPlayBallSfx,
} from "@/lib/commentaryAudio";
import { safeVibrate } from "@/lib/formatHelpers";
import { useMatchStore } from "@/store/useMatchStore";
import type { BallRecord } from "@/types/krikbuzz";

export interface StadiumSfxState {
  readonly notifyLiveBall: (ball: BallRecord) => void;
  readonly reset: () => void;
}

const UNLOCK_EVENTS = ["pointerdown", "click", "touchend", "keydown"] as const;

export function useStadiumSfx(): StadiumSfxState {
  const sfxRef = useRef<StadiumSfxEngine | null>(null);
  const lastSfxSeqRef = useRef(0);
  const unlockedRef = useRef(false);

  useEffect(() => {
    lastSfxSeqRef.current = useMatchStore.getState().lastSeq;
    const engine = new StadiumSfxEngine();
    sfxRef.current = engine;

    const detachUnlock = () => {
      for (const evt of UNLOCK_EVENTS) {
        window.removeEventListener(evt, attemptUnlock, true);
      }
    };

    const attachUnlock = () => {
      for (const evt of UNLOCK_EVENTS) {
        window.addEventListener(evt, attemptUnlock, {
          capture: true,
          passive: true,
        });
      }
    };

    let boundCtx: AudioContext | null = null;
    const handleCtxStateChange = () => {
      if (!boundCtx) {
        return;
      }
      if (boundCtx.state === "running") {
        detachUnlock();
      } else if (boundCtx.state === "suspended") {
        attachUnlock();
      }
    };

    const attemptUnlock = () => {
      unlockedRef.current = true;
      const ctx = engine.unlock();
      if (!ctx) {
        detachUnlock();
        return;
      }
      if (boundCtx !== ctx) {
        if (boundCtx) {
          boundCtx.removeEventListener("statechange", handleCtxStateChange);
        }
        boundCtx = ctx;
        boundCtx.addEventListener("statechange", handleCtxStateChange);
      }
      if (ctx.state === "running") {
        detachUnlock();
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && unlockedRef.current) {
        engine.resumeIfSuspended();
      }
    };

    attachUnlock();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      detachUnlock();
      if (boundCtx) {
        boundCtx.removeEventListener("statechange", handleCtxStateChange);
        boundCtx = null;
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      engine.dispose();
      sfxRef.current = null;
      unlockedRef.current = false;
    };
  }, []);

  const notifyLiveBall = useCallback((ball: BallRecord) => {
    const shouldPlay = shouldPlayBallSfx({
      seq: ball.seq,
      lastSfxSeq: lastSfxSeqRef.current,
      ball,
    });
    if (ball.seq > lastSfxSeqRef.current) {
      lastSfxSeqRef.current = ball.seq;
    }
    if (!shouldPlay) {
      return;
    }
    sfxRef.current?.playForBall(ball);
    const pattern = getHapticPatternForBall(ball);
    if (pattern) {
      safeVibrate(pattern);
    }
  }, []);

  const reset = useCallback(() => {
    lastSfxSeqRef.current = 0;
    sfxRef.current?.silence();
  }, []);

  return {
    notifyLiveBall,
    reset,
  };
}

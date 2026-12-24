"use client";

import { useEffect, useRef, useState } from "react";
import { KrikbuzzLogoMark } from "@/components/KrikbuzzLogoMark";
import { playIntroSting } from "@/lib/introAudio";

export const INTRO_STORAGE_KEY = "krikbuzz_intro_v5_seen";

interface StadiumIntroSequenceProps {
  readonly playAudio: boolean;
  readonly exitToOnboarding?: boolean;
  readonly onComplete: () => void;
}

const EXIT_START_MS = 1160;
const UNMOUNT_MS = 1450;

export function StadiumIntroSequence({
  playAudio,
  exitToOnboarding = false,
  onComplete,
}: StadiumIntroSequenceProps) {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);

  const finishIntro = () => {
    if (finishedRef.current) {
      return;
    }
    finishedRef.current = true;
    if (!exitToOnboarding) {
      delete document.documentElement.dataset.introActive;
    }
    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      onComplete();
      return;
    }
    onComplete();
  };

  const finishRef = useRef(finishIntro);
  useEffect(() => {
    finishRef.current = finishIntro;
  });

  useEffect(() => {
    const cancelAudio = playAudio ? playIntroSting() : () => {};

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        finishRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const exitTimer = setTimeout(() => {
      if (!exitToOnboarding) {
        delete document.documentElement.dataset.introActive;
      }
      setExiting(true);
    }, EXIT_START_MS);

    const unmountTimer = setTimeout(() => {
      finishRef.current();
    }, UNMOUNT_MS);

    return () => {
      cancelAudio();
      clearTimeout(exitTimer);
      clearTimeout(unmountTimer);
      if (!exitToOnboarding) {
        delete document.documentElement.dataset.introActive;
      }
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [playAudio, exitToOnboarding]);

  return (
    <div
      aria-label="Krikbuzz Live broadcast opener"
      className={`fixed inset-0 z-[75] overflow-hidden bg-[#07080B] select-none ${
        exitToOnboarding
          ? ""
          : `transition-opacity duration-[280ms] ease-out ${
              exiting ? "pointer-events-none opacity-0" : "opacity-100"
            }`
      }`}
    >
      <div
        className={`relative h-full w-full transition-opacity duration-[260ms] ${
          exitToOnboarding && exiting ? "opacity-0" : "opacity-100"
        }`}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
          aria-hidden="true"
        />

        <div
          className="horizon-scan pointer-events-none absolute top-1/2 right-0 left-0 h-[1px] -translate-y-1/2 bg-gradient-to-r from-transparent via-[#F5B700] to-[#22D3EE] shadow-[0_0_16px_rgba(245,183,0,0.45)]"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={finishIntro}
          className="absolute top-[max(14px,env(safe-area-inset-top))] right-4 z-20 rounded-lg border border-white/15 bg-[#101218] px-3 py-1.5 text-xs font-medium text-[#9CA3AF] transition hover:border-white/30 hover:text-[#F4F5F7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B700]/60"
        >
          Skip
        </button>

        <div
          className="pointer-events-none relative z-10 flex h-full w-full flex-col items-center justify-center px-4 text-center"
          aria-hidden="true"
        >
          <div className="shutter-reveal">
            <KrikbuzzLogoMark
              badgeSize={72}
              stacked
              wordmarkSizeClass="text-[48px] sm:text-[62px]"
            />
          </div>
          <p className="shutter-reveal-meta mt-4 font-mono text-[11px] tracking-[0.2em] text-[#9CA3AF] uppercase">
            Broadcast Telemetry Locked · Live Match Control
          </p>
        </div>

        <div
          className="pointer-events-none absolute right-0 bottom-[max(28px,env(safe-area-inset-bottom))] left-0 z-20 flex flex-col items-center gap-2.5 px-4"
          aria-hidden="true"
        >
          <div className="relative h-[2px] w-[min(300px,76vw)] overflow-hidden rounded-full bg-white/10">
            <div className="intro-progress-bar h-full w-full bg-gradient-to-r from-[#F5B700] via-[#FF9F1C] to-[#22D3EE]" />
          </div>
          <span className="font-mono text-[10.5px] tracking-[0.16em] text-[#9CA3AF] uppercase">
            CH-01 · HAWK-EYE TELEMETRY · SYNCING LIVE FEED
          </span>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

interface RollingNumberProps {
  readonly value: number;
  readonly className?: string;
}

function RollingDigit({ digit }: { readonly digit: string }) {
  const [strip, setStrip] = useState<{
    readonly prev: string;
    readonly curr: string;
    readonly rolling: boolean;
  }>({ prev: digit, curr: digit, rolling: false });
  const prevDigitRef = useRef(digit);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const previous = prevDigitRef.current;
    if (previous === digit) {
      return;
    }
    prevDigitRef.current = digit;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setStrip({ prev: previous, curr: digit, rolling: true });
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setStrip({ prev: digit, curr: digit, rolling: false });
      }, 240);
    });

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [digit]);

  const handleTransitionEnd = () => {
    if (!strip.rolling) {
      return;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStrip({ prev: strip.curr, curr: strip.curr, rolling: false });
  };

  return (
    <span className="relative inline-block h-[1em] overflow-hidden align-middle leading-none tabular-nums">
      <span
        onTransitionEnd={handleTransitionEnd}
        className="flex flex-col will-change-transform leading-none"
        style={{
          transform: strip.rolling
            ? "translate3d(0, -50%, 0)"
            : "translate3d(0, 0, 0)",
          transition: strip.rolling
            ? "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)"
            : "none",
        }}
      >
        <span className="flex h-[1em] items-center justify-center leading-none">
          {strip.rolling ? strip.prev : strip.curr}
        </span>
        <span
          className="flex h-[1em] items-center justify-center leading-none"
          aria-hidden="true"
        >
          {strip.curr}
        </span>
      </span>
    </span>
  );
}

export function RollingNumber({ value, className = "" }: RollingNumberProps) {
  const text = String(value);

  return (
    <span
      className={`inline-flex h-[1em] items-center overflow-hidden leading-none tabular-nums ${className}`}
    >
      {text.split("").map((digit, index) => (
        <RollingDigit key={text.length - index} digit={digit} />
      ))}
    </span>
  );
}
